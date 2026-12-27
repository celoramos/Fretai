package br.com.fretai.pagamento.infra;

import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.TransferenciaRecusadaException;
import br.com.fretai.pagamento.domain.WebhookInvalidoException;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import br.com.fretai.shared.infra.RestClients;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Asaas (https://docs.asaas.com). Ativado pelo profile {@code asaas}. Fala com
 * o sandbox; qualquer outro endereço movimenta dinheiro de verdade, e aí a
 * aplicação só sobe com {@code ASAAS_PRODUCAO_LIBERADA=true}.
 *
 * Retenção: nesta versão o valor cai na conta Asaas da plataforma e sai por
 * transferência Pix ao motorista. Para custódia de verdade em produção (o
 * Fretaí não tocando no dinheiro nem contabilmente), usar subcontas com split
 * ou a conta escrow do PSP; isso exige contrato e não foi implementado.
 *
 * Integração escrita a partir da documentação pública. AsaasSandboxConferencia
 * (em src/test) a confere contra o sandbox, que exige conta e chave: rode-a
 * antes de usar.
 */
@Component
@Profile("asaas")
class AsaasGatewayPagamento implements GatewayPagamento {

    private static final Logger log = LoggerFactory.getLogger(AsaasGatewayPagamento.class);
    static final String CABECALHO_TOKEN = "asaas-access-token";
    /** O estorno do Asaas não tem id nem campo de referência: ela vai no fim da descrição, que volta nas consultas. */
    static final String DESCRICAO_DA_DEVOLUCAO = "Devolução de parte do frete. Fretaí ";
    static final String PRODUCAO = "asaas";
    /** Gravado em cada pagamento: é o que separa o dinheiro de teste do de verdade ({@link BancoSemDinheiroDeTeste}). */
    static final String SANDBOX = "asaas-sandbox";

    /** Status da cobrança no Asaas: ainda não paga (a vencida continua pagável). */
    private static final Set<String> ABERTA = Set.of("PENDING", "OVERDUE");
    private static final Set<String> JA_DEVOLVIDA = Set.of("REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS");

    /** Status da transferência no Asaas: o dinheiro não saiu de lá. */
    private static final Set<String> NAO_CHEGOU = Set.of("FAILED", "CANCELLED");
    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");
    /** O máximo que o Asaas aceita. */
    static final int POR_PAGINA = 100;
    static final int MAXIMO_DE_PAGINAS = 50;
    /** O relógio do Asaas pode estar atrás do nosso, e perto da meia-noite isso muda o dia da transferência. */
    private static final Duration FOLGA_DO_RELOGIO = Duration.ofHours(1);

    private final String nome;
    private final RestClient api;
    private final JsonMapper json;
    private final byte[] tokenWebhook;
    /** CPF/CNPJ → id do cliente no Asaas, para não recriar o mesmo pagador a cada cobrança. */
    private final Map<String, String> clientes = new ConcurrentHashMap<>();

    AsaasGatewayPagamento(@Value("${fretai.pagamento.asaas.url}") String url,
                          @Value("${fretai.pagamento.asaas.producao-liberada}") boolean producaoLiberada,
                          @Value("${fretai.pagamento.asaas.chave}") String chave,
                          @Value("${fretai.pagamento.asaas.webhook-token}") String tokenWebhook,
                          @Value("${fretai.pagamento.asaas.timeout:10s}") Duration timeout,
                          JsonMapper json) {
        this.nome = url.contains("sandbox") ? SANDBOX : PRODUCAO;
        if (nome.equals(SANDBOX)) {
            log.warn("Asaas no SANDBOX ({}): nenhum Pix daqui vale dinheiro.", url);
        } else if (!producaoLiberada) {
            throw new IllegalStateException("O endereço do Asaas não é o do sandbox (" + url + "): os Pix seriam de verdade. "
                    + "Depois da conferência no sandbox e do contrato de custódia, defina ASAAS_PRODUCAO_LIBERADA=true.");
        }
        if (chave.isBlank() || tokenWebhook.isBlank()) {
            throw new IllegalStateException("Defina ASAAS_CHAVE e ASAAS_WEBHOOK_TOKEN para usar o profile asaas.");
        }
        this.api = RestClients.comTimeout(url, timeout).defaultHeader("access_token", chave).build();
        this.json = json;
        this.tokenWebhook = tokenWebhook.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public String nome() {
        return nome;
    }

    @Override
    public CobrancaPix criarCobrancaPix(NovaCobranca c) {
        String cliente = clientes.computeIfAbsent(c.documento(), doc -> {
            Map<String, Object> pagador = new HashMap<>(Map.of("name", c.nomePagador(), "cpfCnpj", doc));
            if (c.emailPagador() != null) {
                pagador.put("email", c.emailPagador());
            }
            return chamar(() -> api.post().uri("/customers").body(pagador).retrieve().body(Id.class)).id();
        });

        Id cobranca = chamar(() -> api.post().uri("/payments").body(Map.of(
                        "customer", cliente,
                        "billingType", "PIX",
                        "value", c.valor(),
                        "dueDate", c.vencimento().toString(),
                        "description", c.descricao(),
                        "externalReference", c.referencia()))
                .retrieve().body(Id.class));
        QrCode qr = chamar(() -> api.get().uri("/payments/{id}/pixQrCode", cobranca.id())
                .retrieve().body(QrCode.class));
        return new CobrancaPix(cobranca.id(), qr.payload(), qr.encodedImage());
    }

    @Override
    public String transferirPix(Transferencia t) {
        return chamar(() -> pedirTransferencia(t)).id();
    }

    /** O 400 é a resposta dele ao pedido, e não falta de resposta: tratar igual faria o job insistir para sempre. */
    private Id pedirTransferencia(Transferencia t) {
        try {
            return api.post().uri("/transfers").body(Map.of(
                            "value", t.valor(),
                            "pixAddressKey", t.chavePix(),
                            "pixAddressKeyType", tipoChave(t.chavePix()),
                            "description", t.descricao(),
                            "externalReference", t.referencia()))
                    .retrieve().body(Id.class);
        } catch (HttpClientErrorException.BadRequest e) {
            throw new TransferenciaRecusadaException(motivo(e));
        }
    }

    private String motivo(HttpClientErrorException recusa) {
        try {
            Erros erros = json.readValue(recusa.getResponseBodyAsString(StandardCharsets.UTF_8), Erros.class);
            return erros == null || erros.errors() == null || erros.errors().isEmpty() ? null
                    : erros.errors().getFirst().description();
        } catch (JacksonException e) {
            return null;
        }
    }

    /**
     * O Asaas não filtra transferências pela referência, só pela data: percorre as páginas desde o dia do pedido.
     * Resposta estranha ou páginas demais viram erro, porque um "não achei" errado manda o Pix de novo.
     */
    @Override
    public Optional<TransferenciaNoPsp> buscarTransferencia(String referencia, Instant desde) {
        String dia = LocalDate.ofInstant(desde.minus(FOLGA_DO_RELOGIO), BRASILIA).toString();
        for (int pagina = 0; pagina < MAXIMO_DE_PAGINAS; pagina++) {
            int inicio = pagina * POR_PAGINA;
            Transferencias lista = chamar(() -> api.get()
                    .uri("/transfers?dateCreated[ge]={dia}&limit={limite}&offset={inicio}", dia, POR_PAGINA, inicio)
                    .retrieve().body(Transferencias.class));
            if (lista == null || lista.data() == null || lista.hasMore() == null) {
                throw semResposta("A lista de transferências do Asaas veio incompleta.");
            }
            for (TransferenciaAsaas item : lista.data()) {
                if (referencia.equals(item.externalReference())) {
                    return Optional.of(item.paraODominio(item.status() != null && NAO_CHEGOU.contains(item.status())));
                }
            }
            if (!lista.hasMore()) {
                return Optional.empty();
            }
        }
        throw semResposta("Transferências demais no Asaas desde " + dia + " para procurar a referência " + referencia + ".");
    }

    /**
     * O Asaas só estorna o que recebeu: cobrança ainda aberta é excluída, e o QR Code deixa de valer.
     * Quem diz em que pé a cobrança está é ele, não o nosso banco, que pode estar um webhook atrás.
     * Excluída ou já devolvida, não há o que fazer: é a nova tentativa de um estorno que tinha passado.
     */
    @Override
    public void estornar(String cobrancaId) {
        Situacao cobranca = chamar(() -> api.get().uri("/payments/{id}", cobrancaId).retrieve().body(Situacao.class));
        String status = cobranca == null || cobranca.status() == null ? "" : cobranca.status();
        if ((cobranca != null && Boolean.TRUE.equals(cobranca.deleted())) || JA_DEVOLVIDA.contains(status)) {
            return;
        }
        if (ABERTA.contains(status)) {
            chamar(() -> api.delete().uri("/payments/{id}", cobrancaId).retrieve().toBodilessEntity());
        } else {
            chamar(() -> api.post().uri("/payments/{id}/refund", cobrancaId).retrieve().toBodilessEntity());
        }
    }

    @Override
    public void devolver(Devolucao d) {
        chamar(() -> {
            try {
                return api.post().uri("/payments/{id}/refund", d.cobrancaId())
                        .body(Map.of("value", d.valor(), "description", DESCRICAO_DA_DEVOLUCAO + d.referencia()))
                        .retrieve().toBodilessEntity();
            } catch (HttpClientErrorException.BadRequest e) {
                throw new TransferenciaRecusadaException(motivo(e));
            }
        });
    }

    /** Como em {@link #buscarTransferencia}: um "não achei" errado devolve de novo, então na dúvida é erro. */
    @Override
    public Optional<TransferenciaNoPsp> buscarDevolucao(String cobrancaId, String referencia) {
        Estornos lista = chamar(() -> api.get().uri("/payments/{id}/refunds", cobrancaId)
                .retrieve().body(Estornos.class));
        if (lista == null || lista.data() == null || lista.hasMore() == null) {
            throw semResposta("A lista de estornos do Asaas veio incompleta.");
        }
        Optional<TransferenciaNoPsp> achada = lista.data().stream()
                .filter(estorno -> referencia.equals(estorno.referencia()))
                .map(estorno -> estorno.paraODominio(null)).findFirst();
        if (achada.isEmpty() && lista.hasMore()) {
            throw semResposta("Estornos demais na cobrança " + cobrancaId + " para procurar a referência " + referencia + ".");
        }
        return achada;
    }

    /** O Asaas manda o token configurado no painel no cabeçalho asaas-access-token. */
    @Override
    public Optional<NotificacaoPagamento> lerWebhook(String corpo, Map<String, String> cabecalhos) {
        String token = cabecalhos.getOrDefault(CABECALHO_TOKEN, "");
        if (!MessageDigest.isEqual(tokenWebhook, token.getBytes(StandardCharsets.UTF_8))) {
            throw new WebhookInvalidoException("Token do webhook do Asaas inválido.");
        }
        EventoAsaas evento;
        try {
            evento = json.readValue(corpo, EventoAsaas.class);
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Corpo do webhook não é um JSON válido.");
        }
        Optional<NotificacaoPagamento> notificacao = switch (evento.event() == null ? "" : evento.event()) {
            case "PAYMENT_RECEIVED", "PAYMENT_CONFIRMED" -> deCobranca(evento, TipoNotificacao.PAGAMENTO_CONFIRMADO);
            case "PAYMENT_REFUNDED" -> deCobranca(evento, TipoNotificacao.PAGAMENTO_ESTORNADO);
            case "PAYMENT_PARTIALLY_REFUNDED" -> deDevolucao(evento, TipoNotificacao.DEVOLUCAO_CONCLUIDA);
            case "PAYMENT_REFUND_DENIED" -> deDevolucao(evento, TipoNotificacao.DEVOLUCAO_FALHOU);
            case "TRANSFER_DONE" -> deTransferencia(evento, false);
            case "TRANSFER_FAILED", "TRANSFER_CANCELLED" -> deTransferencia(evento, true);
            default -> Optional.empty();
        };
        if (notificacao.isEmpty()) {
            log.debug("Evento do Asaas ignorado: {}", evento.event());
        }
        return notificacao;
    }

    private static Optional<NotificacaoPagamento> deCobranca(EventoAsaas evento, TipoNotificacao tipo) {
        return Optional.ofNullable(evento.payment()).map(p -> new NotificacaoPagamento(evento.id(), tipo, p.id(),
                p.value(), devolucoesResolvidas(evento)));
    }

    /** Estorno parcial que não é nosso foi feito no painel do Asaas: o Fretaí não sabe para que era. */
    private static Optional<NotificacaoPagamento> deDevolucao(EventoAsaas evento, TipoNotificacao tipo) {
        Optional<NotificacaoPagamento> notificacao =
                deCobranca(evento, tipo).filter(n -> !n.transferencias().isEmpty());
        if (notificacao.isEmpty()) {
            log.warn("{} sem devolução pedida pelo Fretaí, na cobrança {}: conferir no painel do Asaas.", evento.event(),
                    evento.payment() == null ? null : evento.payment().id());
        }
        return notificacao;
    }

    /** As nossas que já terminaram, bem ou mal. O aviso traz todos os estornos da cobrança, também os antigos. */
    private static List<TransferenciaNoPsp> devolucoesResolvidas(EventoAsaas evento) {
        if (evento.payment().refunds() == null) {
            return List.of();
        }
        String motivo = evento.additionalInfo() == null ? null : evento.additionalInfo().denialReason();
        return evento.payment().refunds().stream()
                .filter(estorno -> estorno.referencia() != null && estorno.terminou())
                .map(estorno -> estorno.paraODominio(motivo)).toList();
    }

    private static Optional<NotificacaoPagamento> deTransferencia(EventoAsaas evento, boolean falhou) {
        return Optional.ofNullable(evento.transfer())
                .map(t -> NotificacaoPagamento.deTransferencia(evento.id(), t.paraODominio(falhou)));
    }

    private static String tipoChave(String chave) {
        if (chave.contains("@")) return "EMAIL";
        if (chave.startsWith("+")) return "PHONE";
        if (chave.matches("\\d{11}")) return "CPF";
        if (chave.matches("\\d{14}")) return "CNPJ";
        return "EVP";
    }

    private static <T> T chamar(java.util.function.Supplier<T> chamada) {
        try {
            return chamada.get();
        } catch (RestClientException e) {
            throw indisponivel(e);
        }
    }

    private static ServicoExternoIndisponivelException semResposta(String motivo) {
        return indisponivel(new IllegalStateException(motivo));
    }

    private static ServicoExternoIndisponivelException indisponivel(RuntimeException causa) {
        return new ServicoExternoIndisponivelException("PSP indisponível",
                "Não foi possível falar com o provedor de pagamento. Tente de novo.", causa);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Id(String id) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Erros(List<Erro> errors) {
        @JsonIgnoreProperties(ignoreUnknown = true)
        record Erro(String description) {
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record QrCode(String encodedImage, String payload) {
    }

    /** Uma página de GET /transfers. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    record Transferencias(Boolean hasMore, List<TransferenciaAsaas> data) {
    }

    /** A mesma na lista e no webhook. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    record TransferenciaAsaas(String id, String externalReference, String status, String failReason) {

        TransferenciaNoPsp paraODominio(boolean falhou) {
            return new TransferenciaNoPsp(id, externalReference, falhou, falhou ? failReason : null);
        }
    }

    /** GET /payments/{id}/refunds. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    record Estornos(Boolean hasMore, List<Estorno> data) {
    }

    /** O mesmo na lista e no webhook da cobrança. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    record Estorno(String status, String description) {

        /** @return nulo se o estorno não foi pedido pelo Fretaí */
        String referencia() {
            return description != null && description.startsWith(DESCRICAO_DA_DEVOLUCAO)
                    ? description.substring(DESCRICAO_DA_DEVOLUCAO.length()) : null;
        }

        boolean terminou() {
            return "DONE".equals(status) || cancelado();
        }

        private boolean cancelado() {
            return "CANCELLED".equals(status);
        }

        TransferenciaNoPsp paraODominio(String motivo) {
            return new TransferenciaNoPsp(null, referencia(), cancelado(), cancelado() ? motivo : null);
        }
    }

    /** O que interessa de GET /payments/{id}. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    record Situacao(String status, Boolean deleted) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record EventoAsaas(String id, String event, Cobranca payment, TransferenciaAsaas transfer,
                       Detalhes additionalInfo) {
        @JsonIgnoreProperties(ignoreUnknown = true)
        record Cobranca(String id, BigDecimal value, List<Estorno> refunds) {
        }

        @JsonIgnoreProperties(ignoreUnknown = true)
        record Detalhes(String denialReason) {
        }
    }
}

package br.com.fretai.pagamento.infra;

import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.TransferenciaRecusadaException;
import br.com.fretai.pagamento.domain.WebhookInvalidoException;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * PSP de mentira, em memória. Padrão em desenvolvimento e testes: nenhum
 * dinheiro, nenhuma chave, nenhuma rede.
 *
 * Para simular o Pix caindo, mande ao webhook (cabeçalho X-Webhook-Token):
 * <pre>{"idEvento": "evt-1", "tipo": "PAGAMENTO_CONFIRMADO", "cobrancaId": "fake_cob_...", "valor": 180.00}</pre>
 * Sem {@code valor}, vale o da cobrança. Depois de reiniciar a aplicação, as cobranças antigas precisam dele.
 *
 * Para simular um Pix ao motorista que não chegou (a referência é o id do repasse):
 * <pre>{"idEvento": "evt-2", "tipo": "TRANSFERENCIA_FALHOU", "transferenciaId": "fake_trf_...", "referencia": "...",
 * "motivo": "Conta encerrada"}</pre>
 */
@Component
// Só quando pedido: em dev ou test, e nunca junto do Asaas. Antes valia em todo profile que não fosse
// "asaas", e um deploy sem o profile subia com este PSP e o webhook aceitando o token público.
@Profile("(dev | test) & !asaas")
public class FakeGatewayPagamento implements GatewayPagamento {

    static final String CABECALHO_TOKEN = "x-webhook-token";

    private final JsonMapper json;
    private final byte[] tokenWebhook;
    /** Id da cobrança → valor. */
    private final Map<String, BigDecimal> cobrancas = new ConcurrentHashMap<>();
    /** Id da cobrança → referência do pedido. */
    private final Map<String, String> referencias = new ConcurrentHashMap<>();
    private final Set<String> estornadas = ConcurrentHashMap.newKeySet();
    private final List<Transferencia> transferencias = new CopyOnWriteArrayList<>();
    private final List<Devolucao> devolucoes = new CopyOnWriteArrayList<>();
    /** Referência da transferência → id. */
    private final Map<String, String> idsDeTransferencia = new ConcurrentHashMap<>();
    /** Referências das transferências que o banco do motorista recusou. */
    private final Set<String> recusadas = ConcurrentHashMap.newKeySet();
    private volatile boolean foraDoAr;
    private volatile String recusaNaHora;
    private volatile Runnable depoisDeTransferir = () -> {};
    private volatile Runnable depoisDeBuscar = () -> {};
    private volatile Duration demora = Duration.ZERO;

    FakeGatewayPagamento(JsonMapper json, @Value("${fretai.pagamento.fake.webhook-token}") String tokenWebhook) {
        this.json = json;
        this.tokenWebhook = tokenWebhook.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public String nome() {
        return "fake";
    }

    @Override
    public CobrancaPix criarCobrancaPix(NovaCobranca cobranca) {
        exigirNoAr();
        esperar();
        String id = "fake_cob_" + UUID.randomUUID();
        cobrancas.put(id, cobranca.valor());
        referencias.put(id, cobranca.referencia());
        String copiaECola = "00020126FAKE" + cobranca.referencia() + "5204000053039865406" + cobranca.valor();
        return new CobrancaPix(id, copiaECola,
                Base64.getEncoder().encodeToString(copiaECola.getBytes(StandardCharsets.UTF_8)));
    }

    @Override
    public String transferirPix(Transferencia transferencia) {
        exigirNoAr();
        if (recusaNaHora != null) {
            throw new TransferenciaRecusadaException(recusaNaHora);
        }
        transferencias.add(transferencia);
        String id = "fake_trf_" + UUID.randomUUID();
        idsDeTransferencia.put(transferencia.referencia(), id);
        depoisDeTransferir.run();
        return id;
    }

    @Override
    public Optional<TransferenciaNoPsp> buscarTransferencia(String referencia, Instant desde) {
        exigirNoAr();
        Optional<TransferenciaNoPsp> achada = Optional.ofNullable(idsDeTransferencia.get(referencia))
                .map(id -> new TransferenciaNoPsp(id, referencia, recusadas.contains(referencia), null));
        depoisDeBuscar.run();
        return achada;
    }

    /** Para os testes: esta transferência foi aceita e não chegou ao motorista. */
    public void recusar(String referencia) {
        recusadas.add(referencia);
    }

    /** Para os testes: daqui em diante o PSP recusa os pedidos de transferência com este motivo (nulo volta ao normal). */
    public void recusarNaHora(String motivo) {
        this.recusaNaHora = motivo;
    }

    @Override
    public void estornar(String cobrancaId) {
        exigirNoAr();
        estornadas.add(cobrancaId);
    }

    @Override
    public void devolver(Devolucao devolucao) {
        exigirNoAr();
        if (recusaNaHora != null) {
            throw new TransferenciaRecusadaException(recusaNaHora);
        }
        devolucoes.add(devolucao);
        depoisDeTransferir.run();
    }

    @Override
    public Optional<TransferenciaNoPsp> buscarDevolucao(String cobrancaId, String referencia) {
        exigirNoAr();
        return devolucoes(cobrancaId).stream().filter(d -> d.referencia().equals(referencia)).findFirst()
                .map(d -> new TransferenciaNoPsp(null, referencia, recusadas.contains(referencia), null));
    }

    @Override
    public Optional<NotificacaoPagamento> lerWebhook(String corpo, Map<String, String> cabecalhos) {
        String token = cabecalhos.getOrDefault(CABECALHO_TOKEN, "");
        if (!MessageDigest.isEqual(tokenWebhook, token.getBytes(StandardCharsets.UTF_8))) {
            throw new WebhookInvalidoException("Token do webhook inválido.");
        }
        EventoFake evento;
        try {
            evento = json.readValue(corpo, EventoFake.class);
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Corpo do webhook não é um JSON válido.");
        }
        if (evento.idEvento() == null || evento.tipo() == null) {
            throw new IllegalArgumentException("Webhook incompleto: idEvento e tipo são obrigatórios.");
        }
        if (evento.tipo() == TipoNotificacao.TRANSFERENCIA_CONCLUIDA || evento.tipo() == TipoNotificacao.TRANSFERENCIA_FALHOU) {
            if (evento.transferenciaId() == null) {
                throw new IllegalArgumentException("Webhook incompleto: transferenciaId é obrigatório.");
            }
            return Optional.of(NotificacaoPagamento.deTransferencia(evento.idEvento(), new TransferenciaNoPsp(
                    evento.transferenciaId(), evento.referencia(),
                    evento.tipo() == TipoNotificacao.TRANSFERENCIA_FALHOU, evento.motivo())));
        }
        if (evento.cobrancaId() == null) {
            throw new IllegalArgumentException("Webhook incompleto: cobrancaId é obrigatório.");
        }
        if (evento.tipo() == TipoNotificacao.DEVOLUCAO_CONCLUIDA || evento.tipo() == TipoNotificacao.DEVOLUCAO_FALHOU) {
            boolean falhou = evento.tipo() == TipoNotificacao.DEVOLUCAO_FALHOU;
            return Optional.of(new NotificacaoPagamento(evento.idEvento(), evento.tipo(), evento.cobrancaId(), null,
                    List.of(new TransferenciaNoPsp(null, evento.referencia(), falhou, falhou ? evento.motivo() : null))));
        }
        BigDecimal valor = evento.valor() != null ? evento.valor() : cobrancas.get(evento.cobrancaId());
        return Optional.of(NotificacaoPagamento.deCobranca(evento.idEvento(), evento.tipo(), evento.cobrancaId(), valor));
    }

    /**
     * Para os testes simularem o PSP fora do ar: enquanto ligado, cobrança, transferência e estorno
     * falham como falharia a rede. O webhook continua chegando, porque é o PSP quem chama.
     */
    public void foraDoAr(boolean foraDoAr) {
        this.foraDoAr = foraDoAr;
    }

    /**
     * Para os testes: roda com o Pix (ou a devolução) já enviado e antes de a resposta voltar. Se lançar, é a resposta que se
     * perdeu no caminho.
     */
    public void depoisDeTransferir(Runnable acao) {
        this.depoisDeTransferir = acao;
    }

    /** Para os testes: roda com a busca já respondida, antes de quem perguntou agir. */
    public void depoisDeBuscar(Runnable acao) {
        this.depoisDeBuscar = acao;
    }

    /** O Pix sai, mas quem pediu só vê a rede cair. */
    public void perderAResposta() {
        depoisDeTransferir(() -> {
            throw indisponivel();
        });
    }

    /** Para os testes simularem o PSP lento ao gerar a cobrança: dá tempo de um segundo clique chegar no meio. */
    public void demorar(Duration demora) {
        this.demora = demora;
    }

    private void esperar() {
        try {
            Thread.sleep(demora);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private void exigirNoAr() {
        if (foraDoAr) {
            throw indisponivel();
        }
    }

    private static ServicoExternoIndisponivelException indisponivel() {
        return new ServicoExternoIndisponivelException("PSP indisponível",
                "Não foi possível falar com o provedor de pagamento. Tente de novo.", null);
    }

    /** Para os testes conferirem o que "saiu" do PSP. */
    public List<Transferencia> transferencias() {
        return List.copyOf(transferencias);
    }

    /** O que voltou para o pagador desta cobrança, na ordem. */
    public List<Devolucao> devolucoes(String cobrancaId) {
        return devolucoes.stream().filter(d -> d.cobrancaId().equals(cobrancaId)).toList();
    }

    /** Para os testes: as cobranças pedidas com esta referência que ninguém cancelou. */
    public List<String> cobrancasAbertas(String referencia) {
        return referencias.entrySet().stream().filter(c -> c.getValue().equals(referencia) && !foiEstornada(c.getKey()))
                .map(Map.Entry::getKey).toList();
    }

    public boolean foiEstornada(String cobrancaId) {
        return estornadas.contains(cobrancaId);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record EventoFake(String idEvento, TipoNotificacao tipo, String cobrancaId, BigDecimal valor,
                      String transferenciaId, String referencia, String motivo) {
    }
}

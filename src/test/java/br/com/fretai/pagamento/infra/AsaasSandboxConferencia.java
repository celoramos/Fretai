package br.com.fretai.pagamento.infra;

import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.TransferenciaRecusadaException;
import br.com.fretai.shared.infra.RestClients;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * Confere o {@link AsaasGatewayPagamento} contra o sandbox de verdade. O nome não termina em Test de propósito: a
 * suíte e o CI não passam por aqui, porque precisa de internet e de uma chave. Como rodar está no README, em
 * "Conferir o Asaas no sandbox".
 */
@DisplayName("Asaas de verdade (sandbox)")
class AsaasSandboxConferencia {

    /** Chave fictícia que o Asaas publica para o sandbox: a transferência é simulada e ninguém recebe. */
    private static final String CHAVE_PIX_FICTICIA = "cliente-a00001@pix.bcb.gov.br";
    private static final BigDecimal CEM = new BigDecimal("100.00");
    private static final Duration PACIENCIA = Duration.ofSeconds(20);

    private static AsaasGatewayPagamento asaas;
    private static RestClient sandbox;

    @BeforeAll
    static void conectar() throws IOException {
        String chave = configuracao("ASAAS_CHAVE").orElseGet(() -> fail(
                "Falta a chave do sandbox: ponha ASAAS_CHAVE=... no arquivo .env da raiz do projeto (fora do git)."));
        String url = configuracao("ASAAS_URL").orElse("https://api-sandbox.asaas.com/v3");
        // false: com a URL de produção no .env ela para aqui, sem cobrar nem transferir nada.
        asaas = new AsaasGatewayPagamento(url, false, chave, "sem-webhook-aqui", Duration.ofSeconds(20),
                JsonMapper.builder().build());
        sandbox = RestClients.comTimeout(url, Duration.ofSeconds(20)).defaultHeader("access_token", chave).build();
    }

    @Test
    @DisplayName("Cobrança Pix: vem com QR Code e copia e cola, e consta como recebida depois do pagamento")
    void cobranca() {
        GatewayPagamento.CobrancaPix cobranca = cobrar();

        assertFalse(cobranca.copiaECola().isBlank());
        assertFalse(cobranca.qrCodeBase64().isBlank());
        pagar(cobranca.id());
        assertEquals("RECEIVED", cobrancaNoAsaas(cobranca.id()).path("status").asString());
    }

    @Test
    @DisplayName("Pix ao motorista: sai, é achado pela referência, e uma referência desconhecida não é")
    void transferencia() {
        pagar(cobrar().id());
        String referencia = UUID.randomUUID().toString();
        Instant antes = Instant.now();

        String id = asaas.transferirPix(new GatewayPagamento.Transferencia(referencia, new BigDecimal("10.00"),
                CHAVE_PIX_FICTICIA, "Conferência do Fretaí"));

        GatewayPagamento.TransferenciaNoPsp achada = asaas.buscarTransferencia(referencia, antes).orElseThrow();
        assertEquals(id, achada.id());
        assertFalse(achada.falhou());
        assertEquals(Optional.empty(), asaas.buscarTransferencia(UUID.randomUUID().toString(), antes));
        mostrar("transferência", sandbox.get().uri("/transfers/{id}", id).retrieve().body(JsonNode.class));
    }

    @Test
    @DisplayName("Devolução de uma parte: a referência volta inteira na descrição, e a cobrança não vira estornada")
    void devolucaoDeUmaParte() {
        String cobranca = cobrar().id();
        pagar(cobranca);
        String referencia = UUID.randomUUID().toString();

        asaas.devolver(new GatewayPagamento.Devolucao(referencia, cobranca, new BigDecimal("15.50")));

        assertFalse(asaas.buscarDevolucao(cobranca, referencia).orElseThrow().falhou());
        assertEquals(Optional.empty(), asaas.buscarDevolucao(cobranca, UUID.randomUUID().toString()));
        resolverEstorno(cobranca, "confirm");
        JsonNode estorno = esperar("o estorno concluir", () -> estornos(cobranca).path(0),
                e -> "DONE".equals(e.path("status").asString()));
        assertEquals(0, new BigDecimal("15.50").compareTo(estorno.path("value").decimalValue()));
        assertFalse(asaas.buscarDevolucao(cobranca, referencia).orElseThrow().falhou());
        // Não pode ser REFUNDED: esse é o estado de quem recebeu tudo de volta.
        assertEquals("RECEIVED", cobrancaNoAsaas(cobranca).path("status").asString());
        mostrar("cobrança com devolução", cobrancaNoAsaas(cobranca));
    }

    @Test
    @DisplayName("Devolução que o banco recusa: consta como falha, e a seguinte vai com outra referência")
    void devolucaoRecusadaPeloBanco() {
        String cobranca = cobrar().id();
        pagar(cobranca);
        String primeira = UUID.randomUUID().toString();
        String segunda = UUID.randomUUID().toString();

        asaas.devolver(new GatewayPagamento.Devolucao(primeira, cobranca, new BigDecimal("15.50")));
        resolverEstorno(cobranca, "fail");
        esperar("a devolução constar como falha", () -> asaas.buscarDevolucao(cobranca, primeira).orElseThrow(),
                GatewayPagamento.TransferenciaNoPsp::falhou);

        asaas.devolver(new GatewayPagamento.Devolucao(segunda, cobranca, new BigDecimal("15.50")));
        assertFalse(asaas.buscarDevolucao(cobranca, segunda).orElseThrow().falhou());
        assertTrue(asaas.buscarDevolucao(cobranca, primeira).orElseThrow().falhou());
        mostrar("estornos, um recusado e um novo", estornos(cobranca));
    }

    @Test
    @DisplayName("Devolver mais do que entrou é recusado na hora, com o motivo")
    void devolucaoMaiorQueACobranca() {
        String cobranca = cobrar().id();
        pagar(cobranca);

        TransferenciaRecusadaException recusa = assertThrows(TransferenciaRecusadaException.class,
                () -> asaas.devolver(new GatewayPagamento.Devolucao(UUID.randomUUID().toString(), cobranca,
                        new BigDecimal("100.01"))));

        assertFalse(recusa.getMessage() == null || recusa.getMessage().isBlank());
        System.out.println("motivo da recusa: " + recusa.getMessage());
    }

    @Test
    @DisplayName("Cancelamento: a cobrança aberta é excluída, a paga é devolvida, e repetir não dá erro")
    void cancelamento() {
        String aberta = cobrar().id();
        asaas.estornar(aberta);
        assertTrue(cobrancaNoAsaas(aberta).path("deleted").asBoolean());
        asaas.estornar(aberta);

        String paga = cobrar().id();
        pagar(paga);
        asaas.estornar(paga);
        String status = cobrancaNoAsaas(paga).path("status").asString();
        assertTrue(status.startsWith("REFUND"), status);
        asaas.estornar(paga);
    }

    private static GatewayPagamento.CobrancaPix cobrar() {
        return asaas.criarCobrancaPix(new GatewayPagamento.NovaCobranca(UUID.randomUUID().toString(), CEM,
                LocalDate.now().plusDays(1), "Conferência do Fretaí", "Pagador de Teste", "91234507897", null));
    }

    /** O banco não existe no sandbox: quem paga é este endpoint, que só há lá. */
    private static void pagar(String cobranca) {
        sandbox.post().uri("/sandbox/payment/{id}/confirm", cobranca).retrieve().toBodilessEntity();
        esperar("o pagamento entrar", () -> cobrancaNoAsaas(cobranca),
                c -> "RECEIVED".equals(c.path("status").asString()));
    }

    /** @param desfecho confirm ou fail; se o estorno já terminou sozinho, não há o que resolver */
    private static void resolverEstorno(String cobranca, String desfecho) {
        if ("PENDING".equals(estornos(cobranca).path(0).path("status").asString())) {
            sandbox.post().uri("/sandbox/payment/{id}/refund/" + desfecho, cobranca).retrieve().toBodilessEntity();
        }
    }

    private static JsonNode cobrancaNoAsaas(String id) {
        return sandbox.get().uri("/payments/{id}", id).retrieve().body(JsonNode.class);
    }

    private static JsonNode estornos(String cobranca) {
        return sandbox.get().uri("/payments/{id}/refunds", cobranca).retrieve().body(JsonNode.class).path("data");
    }

    /** O sandbox responde antes de terminar: pergunta de novo até o prazo. */
    private static <T> T esperar(String oQue, Supplier<T> consulta, Predicate<T> pronto) {
        Instant limite = Instant.now().plus(PACIENCIA);
        T ultimo = consulta.get();
        while (!pronto.test(ultimo)) {
            if (Instant.now().isAfter(limite)) {
                return fail("Esperei " + PACIENCIA.toSeconds() + " s por " + oQue + ". Última resposta: " + ultimo);
            }
            try {
                Thread.sleep(1000);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return fail("Interrompido.");
            }
            ultimo = consulta.get();
        }
        return ultimo;
    }

    /** Para comparar com o que o adaptador lê, sobretudo onde a documentação não é clara. */
    private static void mostrar(String oQue, JsonNode resposta) {
        System.out.println(oQue + ": " + resposta.toPrettyString());
    }

    /** Variável de ambiente ou linha do .env da raiz, que a aplicação não lê e o git ignora. */
    private static Optional<String> configuracao(String nome) throws IOException {
        String doAmbiente = System.getenv(nome);
        if (doAmbiente != null && !doAmbiente.isBlank()) {
            return Optional.of(doAmbiente.strip());
        }
        Path arquivo = Path.of(".env");
        if (!Files.exists(arquivo)) {
            return Optional.empty();
        }
        return Files.readAllLines(arquivo).stream().map(String::strip).filter(linha -> linha.startsWith(nome + "="))
                .map(linha -> linha.substring(nome.length() + 1).strip().replaceAll("^['\"]|['\"]$", ""))
                .filter(valor -> !valor.isEmpty()).findFirst();
    }
}

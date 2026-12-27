package br.com.fretai.pagamento.infra;

import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.TransferenciaRecusadaException;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import br.com.fretai.support.ServidorHttpFalso;
import java.math.BigDecimal;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Contra um servidor local: confere as chamadas que saem, não o Asaas de verdade. */
@DisplayName("Asaas: o que sai e o que chega")
class AsaasGatewayPagamentoTest {

    private final ServidorHttpFalso servidor = new ServidorHttpFalso();

    @AfterEach
    void parar() {
        servidor.close();
    }

    private AsaasGatewayPagamento asaas() {
        return asaas(servidor.url() + "/sandbox", false);
    }

    private static AsaasGatewayPagamento asaas(String url, boolean producaoLiberada) {
        return new AsaasGatewayPagamento(url, producaoLiberada, "chave-de-teste", "token-do-webhook",
                Duration.ofSeconds(2), JsonMapper.builder().build());
    }

    @Test
    @DisplayName("dinheiro de verdade só com a liberação: sem ela, a aplicação não sobe e diz o que falta")
    void producaoSoLiberada() {
        String producao = "https://api.asaas.com/v3";

        var recusa = assertThrows(IllegalStateException.class, () -> asaas(producao, false));

        assertTrue(recusa.getMessage().contains("ASAAS_PRODUCAO_LIBERADA"), recusa.getMessage());
        assertTrue(recusa.getMessage().contains(producao), recusa.getMessage());
        assertEquals("asaas", asaas(producao, true).nome());
    }

    @Test
    @DisplayName("o pagamento do sandbox fica marcado no banco, para nunca ser confundido com um de verdade")
    void sandboxTemNomeProprio() {
        assertEquals("asaas-sandbox", asaas().nome());
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"PENDING", "OVERDUE"})
    @DisplayName("Cobrança ainda não paga é excluída: o Asaas não estorna o que não recebeu")
    void cobrancaAbertaEExcluida(String status) {
        servidor.responder(200, cobranca(status, false));

        asaas().estornar("pay_1");

        assertEquals(List.of("GET /sandbox/payments/pay_1", "DELETE /sandbox/payments/pay_1"), servidor.chamadas());
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"RECEIVED", "CONFIRMED"})
    @DisplayName("Cobrança paga é devolvida ao pagador")
    void cobrancaPagaEDevolvida(String status) {
        servidor.responder(200, cobranca(status, false));

        asaas().estornar("pay_1");

        assertEquals(List.of("GET /sandbox/payments/pay_1", "POST /sandbox/payments/pay_1/refund"),
                servidor.chamadas());
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS"})
    @DisplayName("Nova tentativa de um estorno que já tinha passado não pede a devolução de novo")
    void jaDevolvidaNaoPedeDeNovo(String status) {
        servidor.responder(200, cobranca(status, false));

        asaas().estornar("pay_1");

        assertEquals(List.of("GET /sandbox/payments/pay_1"), servidor.chamadas());
    }

    @Test
    @DisplayName("Cobrança que já foi excluída não é excluída de novo")
    void jaExcluida() {
        servidor.responder(200, cobranca("PENDING", true));

        asaas().estornar("pay_1");

        assertEquals(List.of("GET /sandbox/payments/pay_1"), servidor.chamadas());
    }

    @Test
    @DisplayName("Asaas fora do ar: o erro sobe, para o job tentar de novo")
    void foraDoAr() {
        servidor.responder(500, "{}");

        assertThrows(ServicoExternoIndisponivelException.class, () -> asaas().estornar("pay_1"));
    }

    @Test
    @DisplayName("Transferência recusada na hora (400): o dinheiro não saiu, e o motivo vem junto")
    void transferenciaRecusada() {
        servidor.responder(400, """
                {"errors": [{"code": "invalid_action", "description": "A chave informada não foi encontrada."}]}""");

        TransferenciaRecusadaException recusa = assertThrows(TransferenciaRecusadaException.class,
                () -> asaas().transferirPix(pix()));

        assertEquals("A chave informada não foi encontrada.", recusa.getMessage());
    }

    @Test
    @DisplayName("Recusa sem explicação ainda é recusa")
    void transferenciaRecusadaSemMotivo() {
        servidor.responder(400, "<html>Bad Request</html>");

        assertNull(assertThrows(TransferenciaRecusadaException.class, () -> asaas().transferirPix(pix())).getMessage());
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(ints = {401, 403, 429, 500, 503})
    @DisplayName("Chave da API errada, limite de pedidos ou Asaas fora do ar não são recusa: o Pix pode ir depois")
    void transferenciaSemResposta(int status) {
        servidor.responder(status, "{}");

        assertThrows(ServicoExternoIndisponivelException.class, () -> asaas().transferirPix(pix()));
    }

    @Test
    @DisplayName("O aviso de cobrança paga leva o valor, para conferir com o combinado")
    void avisoDePagoLevaOValor() {
        String corpo = """
                {"id": "evt_1", "event": "PAYMENT_RECEIVED", "payment": {"id": "pay_1", "value": 99.90}}""";

        GatewayPagamento.NotificacaoPagamento aviso = asaas()
                .lerWebhook(corpo, Map.of("asaas-access-token", "token-do-webhook")).orElseThrow();

        assertEquals("pay_1", aviso.cobrancaId());
        assertEquals(0, new BigDecimal("99.90").compareTo(aviso.valor()));
    }

    @Test
    @DisplayName("Procura a transferência pela referência, página a página, desde o dia do pedido em Brasília")
    void procuraTransferenciaPorPaginas() {
        servidor.responderEmSequencia(
                transferencias(true, "{\"id\": \"tra_1\", \"externalReference\": \"outra\"}, {\"id\": \"tra_2\"}"),
                transferencias(false, "{\"id\": \"tra_3\", \"externalReference\": \"ref-1\", \"status\": \"DONE\"}"));

        // 01:30 UTC do dia 11 ainda é dia 10 em Brasília.
        Optional<GatewayPagamento.TransferenciaNoPsp> achada = asaas().buscarTransferencia("ref-1", Instant.parse("2026-03-11T01:30:00Z"));

        assertEquals(Optional.of(new GatewayPagamento.TransferenciaNoPsp("tra_3", "ref-1", false, null)), achada);
        assertEquals(List.of("dateCreated[ge]=2026-03-10&limit=100&offset=0",
                        "dateCreated[ge]=2026-03-10&limit=100&offset=100"),
                servidor.requisicoes().stream().map(URI::getQuery).toList());
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"FAILED", "CANCELLED"})
    @DisplayName("A transferência achada que não deu certo vem marcada, com o motivo")
    void procuraEAchaAQueFalhou(String status) {
        servidor.responder(200, transferencias(false, """
                {"id": "tra_1", "externalReference": "ref-1", "status": "%s", "failReason": "Conta encerrada"}"""
                .formatted(status)));

        assertEquals(Optional.of(new GatewayPagamento.TransferenciaNoPsp("tra_1", "ref-1", true, "Conta encerrada")),
                asaas().buscarTransferencia("ref-1", Instant.now()));
    }

    @Test
    @DisplayName("Sem o status na resposta, a transferência existe: não vai outra")
    void procuraEAchaSemStatus() {
        servidor.responder(200, transferencias(false, "{\"id\": \"tra_1\", \"externalReference\": \"ref-1\"}"));

        assertEquals(Optional.of(new GatewayPagamento.TransferenciaNoPsp("tra_1", "ref-1", false, null)),
                asaas().buscarTransferencia("ref-1", Instant.now()));
    }

    @Test
    @DisplayName("Pedido logo depois da meia-noite: procura também no dia anterior, por causa do relógio do Asaas")
    void procuraNoDiaAnteriorPertoDaMeiaNoite() {
        servidor.responder(200, transferencias(false, ""));

        assertEquals(Optional.empty(), asaas().buscarTransferencia("ref-1", Instant.parse("2026-03-11T03:00:05Z")));

        assertEquals("dateCreated[ge]=2026-03-10&limit=100&offset=0", servidor.requisicoes().getLast().getQuery());
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"{}", "{\"hasMore\": false}", "{\"data\": []}"})
    @DisplayName("Lista incompleta não vira \"não existe\": seria mandar o Pix de novo")
    void listaIncompletaNaoVaiComoInexistente(String corpo) {
        servidor.responder(200, corpo);

        assertThrows(ServicoExternoIndisponivelException.class,
                () -> asaas().buscarTransferencia("ref-1", Instant.now()));
    }

    @Test
    @DisplayName("Páginas demais também não viram \"não existe\"")
    void paginasDemais() {
        servidor.responder(200, transferencias(true, "{\"id\": \"tra_1\", \"externalReference\": \"outra\"}"));

        assertThrows(ServicoExternoIndisponivelException.class,
                () -> asaas().buscarTransferencia("ref-1", Instant.now()));
        assertEquals(AsaasGatewayPagamento.MAXIMO_DE_PAGINAS, servidor.requisicoes().size());
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource({"TRANSFER_DONE,TRANSFERENCIA_CONCLUIDA", "TRANSFER_FAILED,TRANSFERENCIA_FALHOU",
            "TRANSFER_CANCELLED,TRANSFERENCIA_FALHOU"})
    @DisplayName("O aviso do que aconteceu com a transferência leva o id, a referência e o motivo")
    void avisoDeTransferencia(String evento, GatewayPagamento.TipoNotificacao tipo) {
        boolean falhou = tipo == GatewayPagamento.TipoNotificacao.TRANSFERENCIA_FALHOU;

        GatewayPagamento.NotificacaoPagamento aviso = lerTransferencia(evento).orElseThrow();

        assertEquals("evt_1", aviso.idEvento());
        assertEquals(tipo, aviso.tipo());
        assertEquals(List.of(new GatewayPagamento.TransferenciaNoPsp("tra_1", "ref-1", falhou,
                falhou ? "Conta encerrada" : null)), aviso.transferencias());
    }

    @ParameterizedTest(name = "{0}")
    @ValueSource(strings = {"TRANSFER_CREATED", "TRANSFER_PENDING", "TRANSFER_IN_BANK_PROCESSING"})
    @DisplayName("Transferência ainda no caminho não muda nada")
    void avisoDeTransferenciaNoCaminho(String evento) {
        assertTrue(lerTransferencia(evento).isEmpty());
    }

    @Test
    @DisplayName("Devolver uma parte: estorno com o valor e a referência na descrição, o único campo que o Asaas guarda")
    void devolveUmaParte() {
        asaas().devolver(new GatewayPagamento.Devolucao("ref-1", "pay_1", new BigDecimal("1500.00")));

        assertEquals(List.of("POST /sandbox/payments/pay_1/refund"), servidor.chamadas());
        assertTrue(servidor.ultimoCorpo().contains("\"value\":1500.00"), servidor.ultimoCorpo());
        assertTrue(servidor.ultimoCorpo().contains("ref-1\""), servidor.ultimoCorpo());
    }

    @Test
    @DisplayName("Devolução recusada na hora (400) é recusa, com o motivo; fora do ar, não é")
    void devolucaoRecusada() {
        GatewayPagamento.Devolucao devolucao =
                new GatewayPagamento.Devolucao("ref-1", "pay_1", new BigDecimal("1500.00"));
        servidor.responder(400, "{\"errors\": [{\"description\": \"Saldo insuficiente\"}]}");
        assertEquals("Saldo insuficiente", assertThrows(TransferenciaRecusadaException.class,
                () -> asaas().devolver(devolucao)).getMessage());

        servidor.responder(503, "{}");
        assertThrows(ServicoExternoIndisponivelException.class, () -> asaas().devolver(devolucao));
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource({"PENDING,false", "AWAITING_CRITICAL_ACTION_AUTHORIZATION,false", "DONE,false", "CANCELLED,true"})
    @DisplayName("Procura a devolução entre os estornos da cobrança: só a cancelada não chegou")
    void procuraDevolucao(String status, boolean falhou) {
        servidor.responder(200, transferencias(false, """
                {"status": "DONE", "description": "Estorno feito no painel"}, {"status": "DONE"}, {"status": "%s", "description": "%s"}"""
                .formatted(status, AsaasGatewayPagamento.DESCRICAO_DA_DEVOLUCAO + "ref-1")));

        assertEquals(Optional.of(new GatewayPagamento.TransferenciaNoPsp(null, "ref-1", falhou, null)),
                asaas().buscarDevolucao("pay_1", "ref-1"));
        assertEquals(Optional.empty(), asaas().buscarDevolucao("pay_1", "ref-2"));
        assertEquals("GET /sandbox/payments/pay_1/refunds", servidor.chamadas().getFirst());
    }

    @Test
    @DisplayName("Lista de estornos incompleta não vira \"não existe\": seria devolver de novo")
    void listaDeEstornosIncompleta() {
        for (String corpo : List.of("{}", "{\"hasMore\": false}", transferencias(true, ""))) {
            servidor.responder(200, corpo);
            assertThrows(ServicoExternoIndisponivelException.class, () -> asaas().buscarDevolucao("pay_1", "ref-1"), corpo);
        }
    }

    @Test
    @DisplayName("Aviso de estorno parcial: conta o que houve com as nossas devoluções e ignora a que ainda está a caminho")
    void avisoDeEstornoParcial() {
        GatewayPagamento.NotificacaoPagamento aviso = lerEstorno("PAYMENT_PARTIALLY_REFUNDED",
                estorno("CANCELLED", "ref-1"), estorno("DONE", "ref-2"), estorno("PENDING", "ref-3")).orElseThrow();

        assertEquals(GatewayPagamento.TipoNotificacao.DEVOLUCAO_CONCLUIDA, aviso.tipo());
        assertEquals("pay_1", aviso.cobrancaId());
        assertEquals(List.of(new GatewayPagamento.TransferenciaNoPsp(null, "ref-1", true, null),
                new GatewayPagamento.TransferenciaNoPsp(null, "ref-2", false, null)), aviso.transferencias());
    }

    @Test
    @DisplayName("Estorno parcial feito no painel do Asaas não é devolução do Fretaí, nem estorno da cobrança inteira")
    void avisoDeEstornoParcialDeFora() {
        assertEquals(Optional.empty(), lerEstorno("PAYMENT_PARTIALLY_REFUNDED", """
                {"status": "DONE", "description": "Acerto por telefone"}"""));
        assertEquals(Optional.empty(), asaas().lerWebhook("""
                {"id": "evt_1", "event": "PAYMENT_PARTIALLY_REFUNDED", "payment": {"id": "pay_1", "refunds": null}}""",
                Map.of("asaas-access-token", "token-do-webhook")));
    }

    @Test
    @DisplayName("Aviso de estorno negado leva o motivo")
    void avisoDeEstornoNegado() {
        GatewayPagamento.NotificacaoPagamento aviso =
                lerEstorno("PAYMENT_REFUND_DENIED", estorno("CANCELLED", "ref-1")).orElseThrow();

        assertEquals(GatewayPagamento.TipoNotificacao.DEVOLUCAO_FALHOU, aviso.tipo());
        assertEquals(List.of(new GatewayPagamento.TransferenciaNoPsp(null, "ref-1", true, "Conta encerrada")),
                aviso.transferencias());
    }

    @Test
    @DisplayName("Cobrança estornada por inteiro continua sendo estorno, e leva junto as nossas devoluções")
    void avisoDeEstornoTotal() {
        GatewayPagamento.NotificacaoPagamento aviso =
                lerEstorno("PAYMENT_REFUNDED", estorno("DONE", "ref-1")).orElseThrow();

        assertEquals(GatewayPagamento.TipoNotificacao.PAGAMENTO_ESTORNADO, aviso.tipo());
        assertEquals(1, aviso.transferencias().size());
        assertEquals(List.of(), lerEstorno("PAYMENT_REFUNDED").orElseThrow().transferencias());
    }

    private Optional<GatewayPagamento.NotificacaoPagamento> lerEstorno(String evento, String... estornos) {
        return asaas().lerWebhook("""
                {"id": "evt_1", "event": "%s", "payment": {"id": "pay_1", "value": 100.0, "refunds": [%s]}%s}"""
                .formatted(evento, String.join(", ", estornos), evento.equals("PAYMENT_REFUND_DENIED")
                        ? ", \"additionalInfo\": {\"denialReason\": \"Conta encerrada\"}" : ""),
                Map.of("asaas-access-token", "token-do-webhook"));
    }

    private static String estorno(String status, String referencia) {
        return "{\"status\": \"%s\", \"value\": 10.0, \"description\": \"%s\"}"
                .formatted(status, AsaasGatewayPagamento.DESCRICAO_DA_DEVOLUCAO + referencia);
    }

    private Optional<GatewayPagamento.NotificacaoPagamento> lerTransferencia(String evento) {
        return asaas().lerWebhook("""
                {"id": "evt_1", "event": "%s", "transfer": {"id": "tra_1", "value": 60.00,
                 "externalReference": "ref-1", "failReason": "Conta encerrada"}}""".formatted(evento),
                Map.of("asaas-access-token", "token-do-webhook"));
    }

    private static GatewayPagamento.Transferencia pix() {
        return new GatewayPagamento.Transferencia("ref-1", new BigDecimal("100.00"), "a@b.com", "Saldo do frete");
    }

    private static String transferencias(boolean temMais, String itens) {
        return "{\"object\": \"list\", \"hasMore\": %s, \"data\": [%s]}".formatted(temMais, itens);
    }

    private static String cobranca(String status, boolean excluida) {
        return """
                {"object": "payment", "id": "pay_1", "status": "%s", "deleted": %s, "value": 100.0}"""
                .formatted(status, excluida);
    }
}

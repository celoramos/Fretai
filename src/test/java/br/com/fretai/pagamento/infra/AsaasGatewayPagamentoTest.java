package br.com.fretai.pagamento.infra;

import br.com.fretai.pagamento.domain.GatewayPagamento;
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
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Contra um servidor local: confere as chamadas que saem, não o Asaas de verdade. */
@DisplayName("Asaas: o que sai e o que chega")
class AsaasGatewayPagamentoTest {

    private final ServidorHttpFalso servidor = new ServidorHttpFalso();

    @AfterEach
    void parar() {
        servidor.close();
    }

    /** O gateway só sobe com URL de sandbox. */
    private AsaasGatewayPagamento asaas() {
        return new AsaasGatewayPagamento(servidor.url() + "/sandbox", "chave-de-teste", "token-do-webhook",
                Duration.ofSeconds(2), JsonMapper.builder().build());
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
                transferencias(false, "{\"id\": \"tra_3\", \"externalReference\": \"ref-1\"}"));

        // 01:30 UTC do dia 11 ainda é dia 10 em Brasília.
        Optional<String> achada = asaas().buscarTransferencia("ref-1", Instant.parse("2026-03-11T01:30:00Z"));

        assertEquals(Optional.of("tra_3"), achada);
        assertEquals(List.of("dateCreated[ge]=2026-03-10&limit=100&offset=0",
                        "dateCreated[ge]=2026-03-10&limit=100&offset=100"),
                servidor.requisicoes().stream().map(URI::getQuery).toList());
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

    private static String transferencias(boolean temMais, String itens) {
        return "{\"object\": \"list\", \"hasMore\": %s, \"data\": [%s]}".formatted(temMais, itens);
    }

    private static String cobranca(String status, boolean excluida) {
        return """
                {"object": "payment", "id": "pay_1", "status": "%s", "deleted": %s, "value": 100.0}"""
                .formatted(status, excluida);
    }
}

package br.com.fretai.pagamento.infra;

import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@DisplayName("Dinheiro de teste não vira Pix de verdade")
class BancoSemDinheiroDeTesteTest {

    private final PagamentoRepository pagamentos = mock(PagamentoRepository.class);

    @Test
    @DisplayName("em produção, com pagamento do sandbox no banco, a aplicação não sobe e diz o que fazer")
    void producaoNaoSobeComPagamentoDeTeste() {
        when(pagamentos.existsByGatewayNot("asaas")).thenReturn(true);

        var recusa = assertThrows(IllegalStateException.class, () -> conferir("asaas"));

        assertTrue(recusa.getMessage().contains("banco vazio"), recusa.getMessage());
    }

    @Test
    @DisplayName("em produção, com o banco vazio ou só com Pix de verdade, sobe")
    void producaoSobeComBancoLimpo() {
        when(pagamentos.existsByGatewayNot("asaas")).thenReturn(false);

        assertDoesNotThrow(() -> conferir("asaas"));
    }

    @Test
    @DisplayName("no sandbox, qualquer banco serve: nada ali vale dinheiro")
    void sandboxSobeComQualquerBanco() {
        when(pagamentos.existsByGatewayNot("asaas")).thenReturn(true);

        assertDoesNotThrow(() -> conferir("asaas-sandbox"));
    }

    private void conferir(String nomeDoGateway) {
        GatewayPagamento gateway = mock(GatewayPagamento.class);
        when(gateway.nome()).thenReturn(nomeDoGateway);
        new BancoSemDinheiroDeTeste(gateway, pagamentos).afterSingletonsInstantiated();
    }
}

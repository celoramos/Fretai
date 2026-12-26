package br.com.fretai.frete.domain;

import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.support.Fixtures;
import br.com.fretai.usuario.domain.CategoriaVeiculo;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.veiculo.domain.Veiculo;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Proposta")
class PropostaTest {

    private final Motorista motorista = comId(Fixtures.motorista(CategoriaVeiculo.CAMINHAO));
    private final Frete frete = Fixtures.fretePublicado(Fixtures.embarcador(), null);
    private final Autor autor = new Autor(motorista.getId(), Papel.MOTORISTA);

    private Proposta proposta(String valor, String adiantamento) {
        return new Proposta(frete, motorista, Fixtures.carretaSider(motorista), autor, new BigDecimal(valor),
                new BigDecimal(adiantamento), Fixtures.DIA_COMUM.plusDays(2), null);
    }

    @Test
    @DisplayName("Adiantamento fora de 0–100% e valor zerado são recusados")
    void limites() {
        assertThrows(RegraNegocioException.class, () -> proposta("5000", "101"));
        assertThrows(RegraNegocioException.class, () -> proposta("5000", "-1"));
        assertThrows(RegraNegocioException.class, () -> proposta("0", "10"));
        assertDoesNotThrow(() -> proposta("5000", "100"));
    }

    @Test
    @DisplayName("Prazo de entrega antes da coleta é recusado")
    void prazo() {
        assertThrows(RegraNegocioException.class, () -> new Proposta(frete, motorista, null, autor,
                new BigDecimal("5000"), BigDecimal.ZERO, Fixtures.DIA_COMUM.minusDays(1), null));
    }

    @Test
    @DisplayName("Aceite copia as condições para o frete; proposta respondida não muda mais")
    void aceite() {
        Proposta p = proposta("7000.00", "40");
        frete.receberProposta(autor);

        frete.aceitarProposta(p, null, new Autor(UUID.randomUUID(), Papel.EMPRESA));

        assertEquals(StatusProposta.ACEITA, p.getStatus());
        assertEquals(StatusFrete.ACEITO, frete.getStatus());
        assertEquals(new BigDecimal("7000.00"), frete.getValorAcordado());
        assertEquals(new BigDecimal("40"), frete.getAdiantamentoPercentual());
        assertThrows(IllegalStateException.class, p::recusar);
    }

    @Test
    @DisplayName("Quem aceita direto leva o adiantamento que a empresa anunciou")
    void aceiteDiretoComAdiantamento() {
        Frete anunciado = Fixtures.fretePublicado(Fixtures.embarcador());
        anunciado.definirAdiantamento(new BigDecimal("40"));

        anunciado.aceitarPeloValorAnunciado(motorista, Fixtures.carretaSider(motorista), autor);

        assertEquals(new BigDecimal("40"), anunciado.getAdiantamentoPercentual());
    }

    @Test
    @DisplayName("O adiantamento anunciado vai de 0 a 100% e não muda depois da primeira proposta")
    void adiantamentoAnunciado() {
        Frete anunciado = Fixtures.fretePublicado(Fixtures.embarcador());
        assertEquals(BigDecimal.ZERO, anunciado.getAdiantamentoAnunciado());
        assertThrows(RegraNegocioException.class, () -> anunciado.definirAdiantamento(new BigDecimal("101")));
        assertThrows(RegraNegocioException.class, () -> anunciado.definirAdiantamento(new BigDecimal("-1")));
        anunciado.definirAdiantamento(new BigDecimal("30"));

        anunciado.receberProposta(autor);

        assertThrows(IllegalStateException.class, () -> anunciado.definirAdiantamento(new BigDecimal("50")));
        assertDoesNotThrow(() -> anunciado.definirAdiantamento(new BigDecimal("30.00")));
        assertEquals(new BigDecimal("30"), anunciado.getAdiantamentoAnunciado());
    }

    @Test
    @DisplayName("Em frete de pessoa física nada sai antes da entrega: proposta com adiantamento é recusada")
    void clienteNaoAdianta() {
        Frete deCliente = Fixtures.fretePendente();
        Veiculo veiculo = Fixtures.carretaSider(motorista);

        assertThrows(RegraNegocioException.class, () -> new Proposta(deCliente, motorista, veiculo, autor,
                new BigDecimal("200"), new BigDecimal("40"), null, null));
        assertThrows(RegraNegocioException.class, () -> deCliente.definirAdiantamento(new BigDecimal("40")));
    }

    @Test
    @DisplayName("Frete a combinar não aceita 'pelo valor anunciado'")
    void aCombinar() {
        assertThrows(RegraNegocioException.class,
                () -> frete.aceitarPeloValorAnunciado(motorista, Fixtures.carretaSider(motorista), autor));
        assertEquals(StatusFrete.PUBLICADO, frete.getStatus());
    }

    @Test
    @DisplayName("Veículo desativado não fecha frete de cliente, nem direto nem por proposta antiga")
    void veiculoDesativado() {
        Frete deCliente = Fixtures.fretePendente();
        Veiculo veiculo = Fixtures.carretaSider(motorista);
        Proposta antiga = new Proposta(deCliente, motorista, veiculo, autor, new BigDecimal("200"), BigDecimal.ZERO, null, null);
        deCliente.receberProposta(autor);
        veiculo.desativar();

        RegraNegocioException direto = assertThrows(RegraNegocioException.class,
                () -> deCliente.aceitarPeloValorAnunciado(motorista, veiculo, autor));
        assertThrows(RegraNegocioException.class,
                () -> deCliente.aceitarProposta(antiga, null, new Autor(UUID.randomUUID(), Papel.CLIENTE)));

        assertEquals("O veículo XYZ1A23 não está mais no cadastro do motorista.", direto.getMessage());
        assertEquals(StatusFrete.PROPOSTA_ENVIADA, deCliente.getStatus());
        assertEquals(StatusProposta.ENVIADA, antiga.getStatus());
    }

    private static <T> T comId(T entidade) {
        ReflectionTestUtils.setField(entidade, "id", UUID.randomUUID());
        return entidade;
    }
}

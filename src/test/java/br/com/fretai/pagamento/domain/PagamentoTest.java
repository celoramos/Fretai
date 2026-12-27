package br.com.fretai.pagamento.domain;

import br.com.fretai.frete.domain.Autor;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.support.Fixtures;
import br.com.fretai.usuario.domain.CategoriaVeiculo;
import br.com.fretai.usuario.domain.Motorista;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Pagamento com garantia")
class PagamentoTest {

    private Pagamento pagamento;

    @BeforeEach
    void setUp() {
        Motorista motorista = Fixtures.motorista(CategoriaVeiculo.CAMINHAO);
        ReflectionTestUtils.setField(motorista, "id", UUID.randomUUID());
        Frete frete = Fixtures.fretePendente();
        frete.aceitarPeloValorAnunciado(motorista, null, new Autor(motorista.getId(), Papel.MOTORISTA));
        pagamento = new Pagamento(frete, new BigDecimal("10000.00"), new BigDecimal("40"),
                Instant.now().plus(Duration.ofDays(2)), "fake",
                new GatewayPagamento.CobrancaPix("cob-1", "copia", "qr"));
    }

    @Test
    @DisplayName("Divide valor em adiantamento e saldo pelo percentual combinado")
    void divisao() {
        assertEquals(new BigDecimal("4000.00"), pagamento.getValorAdiantamento());
        assertEquals(new BigDecimal("6000.00"), pagamento.getValorSaldo());
        assertEquals(StatusPagamento.PENDENTE, pagamento.getStatus());
    }

    @Test
    @DisplayName("Sem taxa, o Pix é o valor do frete")
    void semTaxa() {
        assertEquals(0, BigDecimal.ZERO.compareTo(pagamento.getTaxa()));
        assertEquals(new BigDecimal("10000.00"), pagamento.getValorCobrado());
    }

    @Test
    @DisplayName("A taxa entra no Pix de quem contrata e não sai da parte do motorista")
    void taxaSomadaNoPix() {
        Pagamento comTaxa = comTaxa("40");

        assertEquals(new BigDecimal("300.00"), comTaxa.getTaxa());
        assertEquals(new BigDecimal("10300.00"), comTaxa.getValorCobrado());
        assertEquals(new BigDecimal("10000.00"), comTaxa.getValorAdiantamento().add(comTaxa.getValorSaldo()));
        assertFalse(comTaxa.cobertoPor(new BigDecimal("10299.99")), "falta um centavo da taxa");
        assertTrue(comTaxa.cobertoPor(new BigDecimal("10300.00")));
    }

    @Test
    @DisplayName("Se nada fica com o motorista, a taxa volta junto; se uma parte fica, a taxa não volta")
    void taxaNaDevolucao() {
        Autor admin = new Autor(UUID.randomUUID(), Papel.ADMIN);
        Pagamento tudo = comTaxa("0");
        tudo.bloquearSaldo();
        tudo.dividirSaldo(BigDecimal.ZERO, admin);
        assertTrue(tudo.devolveTudo());
        assertEquals(new BigDecimal("10300.00"), tudo.valorDa(Parcela.DEVOLUCAO));

        Pagamento parte = comTaxa("0");
        parte.bloquearSaldo();
        parte.dividirSaldo(new BigDecimal("4000.00"), admin);
        assertFalse(parte.devolveTudo());
        assertEquals(new BigDecimal("6000.00"), parte.valorDa(Parcela.DEVOLUCAO));
    }

    @Test
    @DisplayName("A estadia não tem taxa: o Pix é o que vai para o motorista")
    void estadiaSemTaxa() {
        Pagamento estadia = Pagamento.daEstadia(comTaxa("0").getFrete(), new BigDecimal("300.00"),
                Instant.now().plus(Duration.ofDays(2)), "fake", new GatewayPagamento.CobrancaPix("cob-3", "copia", "qr"));

        assertEquals(new BigDecimal("300.00"), estadia.getValorCobrado());
    }

    /** O mesmo frete de R$ 10.000,00, publicado com 3% de taxa. */
    private static Pagamento comTaxa(String adiantamento) {
        Motorista motorista = Fixtures.motorista(CategoriaVeiculo.CAMINHAO);
        ReflectionTestUtils.setField(motorista, "id", UUID.randomUUID());
        Frete frete = Fixtures.fretePendente();
        frete.definirTaxa(new BigDecimal("3"));
        frete.aceitarPeloValorAnunciado(motorista, null, new Autor(motorista.getId(), Papel.MOTORISTA));
        return new Pagamento(frete, new BigDecimal("10000.00"), new BigDecimal(adiantamento),
                Instant.now().plus(Duration.ofDays(2)), "fake",
                new GatewayPagamento.CobrancaPix("cob-taxa", "copia", "qr"));
    }

    @Test
    @DisplayName("PENDENTE → RETIDO → ADIANTAMENTO_LIBERADO → LIBERADO, só depois da janela")
    void fluxo() {
        pagamento.confirmarRecebimento(Instant.now());
        assertTrue(pagamento.pagoEmDia());
        pagamento.registrarAdiantamento("trf-1");

        assertFalse(pagamento.saldoPodeSair(Instant.now()), "sem canhoto, nada de saldo");
        pagamento.agendarLiberacaoSaldo(Instant.now().plus(Duration.ofHours(24)));
        assertFalse(pagamento.saldoPodeSair(Instant.now()), "janela de contestação aberta");
        assertTrue(pagamento.saldoPodeSair(Instant.now().plus(Duration.ofHours(25))));

        pagamento.agendarLiberacaoSaldo(Instant.now().minusSeconds(1));
        pagamento.registrarSaldo("trf-2");
        assertEquals(StatusPagamento.LIBERADO, pagamento.getStatus());
    }

    @Test
    @DisplayName("A estadia é outra cobrança: paga, sai inteira de uma vez, sem janela de contestação")
    void estadia() {
        Pagamento estadia = Pagamento.daEstadia(pagamento.getFrete(), new BigDecimal("300.00"),
                Instant.now().plus(Duration.ofDays(2)), "fake", new GatewayPagamento.CobrancaPix("cob-2", "copia", "qr"));
        assertThrows(IllegalStateException.class, () -> estadia.registrarEstadia("trf"), "ninguém pagou ainda");

        estadia.confirmarRecebimento(Instant.now());
        assertFalse(estadia.aguarda(Parcela.ADIANTAMENTO), "não há adiantamento de estadia");
        assertTrue(estadia.aguarda(Parcela.ESTADIA));
        assertEquals(new BigDecimal("300.00"), estadia.valorDa(Parcela.ESTADIA));

        estadia.registrarEstadia("trf-e");
        assertEquals(StatusPagamento.LIBERADO, estadia.getStatus());
        assertFalse(estadia.aguarda(Parcela.ESTADIA), "o mesmo Pix não sai duas vezes");

        estadia.desfazerRepasse(Parcela.ESTADIA);
        assertEquals(StatusPagamento.RETIDO, estadia.getStatus(), "o banco devolveu: volta a esperar o repasse");
    }

    @Test
    @DisplayName("O Pix do frete não sai como estadia")
    void freteNaoSaiComoEstadia() {
        pagamento.confirmarRecebimento(Instant.now());
        assertFalse(pagamento.aguarda(Parcela.ESTADIA));
        assertThrows(IllegalStateException.class, () -> pagamento.registrarEstadia("trf"));
    }

    @Test
    @DisplayName("Saldo bloqueado por contestação não sai, nem com a janela vencida")
    void contestacao() {
        pagamento.confirmarRecebimento(Instant.now());
        pagamento.registrarAdiantamento(null);
        pagamento.agendarLiberacaoSaldo(Instant.now().minusSeconds(1));
        pagamento.bloquearSaldo();

        assertFalse(pagamento.saldoPodeSair(Instant.now()));
        assertThrows(IllegalStateException.class, () -> pagamento.registrarSaldo("x"));
    }

    @Test
    @DisplayName("Estorno só antes de o dinheiro começar a sair")
    void estorno() {
        pagamento.confirmarRecebimento(Instant.now());
        pagamento.registrarAdiantamento("trf-1");

        assertThrows(IllegalStateException.class, pagamento::estornar);
    }

    @Test
    @DisplayName("Estorno feito no PSP vale depois do adiantamento, e o saldo não pode mais sair")
    void estornoDoPsp() {
        pagamento.confirmarRecebimento(Instant.now());
        pagamento.registrarAdiantamento("trf-1");
        pagamento.agendarLiberacaoSaldo(Instant.now().minusSeconds(1));

        pagamento.registrarEstornoDoPsp();

        assertEquals(StatusPagamento.ESTORNADO, pagamento.getStatus());
        assertFalse(pagamento.saldoPodeSair(Instant.now()));
        assertThrows(IllegalStateException.class, () -> pagamento.registrarSaldo("trf-2"));
    }

    @Test
    @DisplayName("Com tudo já pago ao motorista, o estorno do PSP não reescreve a história")
    void estornoDoPspDepoisDeLiberado() {
        pagamento.confirmarRecebimento(Instant.now());
        pagamento.registrarAdiantamento("trf-1");
        pagamento.agendarLiberacaoSaldo(Instant.now().minusSeconds(1));
        pagamento.registrarSaldo("trf-2");

        pagamento.registrarEstornoDoPsp();

        assertEquals(StatusPagamento.LIBERADO, pagamento.getStatus());
    }

    @Test
    @DisplayName("Pix que não chegou volta a parcela dele, e só ela")
    void desfazerRepasse() {
        pagamento.confirmarRecebimento(Instant.now());
        pagamento.registrarAdiantamento("trf-1");
        pagamento.desfazerRepasse(Parcela.ADIANTAMENTO);
        assertEquals(StatusPagamento.RETIDO, pagamento.getStatus());
        assertNull(pagamento.getAdiantamentoLiberadoEm());

        pagamento.registrarAdiantamento("trf-2");
        pagamento.agendarLiberacaoSaldo(Instant.now().minusSeconds(1));
        pagamento.registrarSaldo("trf-3");
        pagamento.desfazerRepasse(Parcela.SALDO);
        assertEquals(StatusPagamento.ADIANTAMENTO_LIBERADO, pagamento.getStatus());
        assertNull(pagamento.getSaldoLiberadoEm());
        assertNotNull(pagamento.getAdiantamentoLiberadoEm());
        assertTrue(pagamento.saldoPodeSair(Instant.now()));
    }

    @Test
    @DisplayName("Saldo que falha depois de o PSP devolver a cobrança não sai de novo: o dinheiro não está mais lá")
    void desfazerSaldoDepoisDoEstorno() {
        pagamento.confirmarRecebimento(Instant.now());
        pagamento.registrarAdiantamento("trf-1");
        pagamento.agendarLiberacaoSaldo(Instant.now().minusSeconds(1));
        pagamento.registrarSaldo("trf-2");
        pagamento.registrarEstornoDoPsp();

        pagamento.desfazerRepasse(Parcela.SALDO);

        assertEquals(StatusPagamento.ESTORNADO, pagamento.getStatus());
        assertFalse(pagamento.saldoPodeSair(Instant.now()));
    }

    @Test
    @DisplayName("Adiantamento que falha com o saldo já pago não mexe no saldo")
    void desfazerAdiantamentoDepoisDoSaldo() {
        pagamento.confirmarRecebimento(Instant.now());
        pagamento.registrarAdiantamento("trf-1");
        pagamento.agendarLiberacaoSaldo(Instant.now().minusSeconds(1));
        pagamento.registrarSaldo("trf-2");

        pagamento.desfazerRepasse(Parcela.ADIANTAMENTO);

        assertEquals(StatusPagamento.LIBERADO, pagamento.getStatus());
        assertFalse(pagamento.aguarda(Parcela.ADIANTAMENTO));
        assertNull(pagamento.getAdiantamentoLiberadoEm(), "não chegou, então não conta como renda");
    }

    @Test
    @DisplayName("Pago depois do vencimento não conta como em dia")
    void atrasado() {
        pagamento.confirmarRecebimento(Instant.now().plus(Duration.ofDays(3)));
        assertFalse(pagamento.pagoEmDia());
    }
}

package br.com.fretai.frete.domain;

import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.support.Fixtures;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.CategoriaVeiculo;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import br.com.fretai.shared.seguranca.Papel;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Máquina de estados do Frete")
class FreteTest {

    private static final Autor AUTOR = new Autor(UUID.randomUUID(), Papel.MOTORISTA);

    private Frete frete;
    private Motorista motorista;

    @BeforeEach
    void setUp() {
        frete = Fixtures.fretePendente();
        motorista = Fixtures.motorista(CategoriaVeiculo.UTILITARIO);
    }

    @Test
    @DisplayName("Nasce PUBLICADO, sem motorista, com o primeiro evento na trilha")
    void nascePendente() {
        assertEquals(StatusFrete.PUBLICADO, frete.getStatus());
        assertNull(frete.getMotorista());
        assertNotNull(frete.getCriadoEm());
        assertEquals(1, frete.getEventos().size());
        assertNull(frete.getEventos().get(0).getStatusAnterior());
        assertEquals(StatusFrete.PUBLICADO, frete.getEventos().get(0).getStatusNovo());
    }

    @Test
    @DisplayName("O aviso de frete de volta fica com a hora do primeiro; o segundo não muda nada")
    void avisoDeRetornoUmaVez() {
        java.time.Instant primeiro = java.time.Instant.parse("2026-12-14T11:00:00Z");
        frete.registrarAvisoDeRetorno(primeiro);
        frete.registrarAvisoDeRetorno(primeiro.plusSeconds(3600));
        assertEquals(primeiro, frete.getRetornoAvisadoEm());
    }

    @Test
    @DisplayName("Fluxo feliz: PUBLICADO → PROPOSTA_ENVIADA → ACEITO → EM_TRANSITO → ENTREGUE → PAGO")
    void fluxoCompleto() {
        frete.aceitarPeloValorAnunciado(motorista, null, AUTOR);
        assertEquals(StatusFrete.ACEITO, frete.getStatus());
        assertSame(motorista, frete.getMotorista());
        assertNotNull(frete.getAceitoEm());

        frete.iniciarTransporte(AUTOR);
        assertEquals(StatusFrete.EM_TRANSITO, frete.getStatus());

        frete.concluir(AUTOR);
        assertEquals(StatusFrete.ENTREGUE, frete.getStatus());
        assertNotNull(frete.getConcluidoEm());

        frete.registrarPagamento(Autor.SISTEMA);
        assertEquals(StatusFrete.PAGO, frete.getStatus());
        assertNotNull(frete.getPagoEm());
        assertEquals(new BigDecimal("180.00"), frete.getValorAcordado());

        // Cada transição deixou um evento, na ordem.
        assertEquals(List.of(StatusFrete.PUBLICADO, StatusFrete.PROPOSTA_ENVIADA, StatusFrete.ACEITO,
                        StatusFrete.EM_TRANSITO, StatusFrete.ENTREGUE, StatusFrete.PAGO),
                frete.getEventos().stream().map(EventoFrete::getStatusNovo).toList());
        assertNull(frete.getEventos().get(5).getAutorId(), "pagamento foi o sistema");
    }

    @Nested
    @DisplayName("Transições inválidas")
    class TransicoesInvalidas {

        @Test
        void naoIniciaTransporteSemMotorista() {
            assertThrows(IllegalStateException.class, () -> frete.iniciarTransporte(AUTOR));
        }

        @Test
        void naoConcluiSemEstarEmTransito() {
            frete.aceitarPeloValorAnunciado(motorista, null, AUTOR);
            assertThrows(IllegalStateException.class, () -> frete.concluir(AUTOR));
        }

        @Test
        void naoAceitaDuasVezes() {
            frete.aceitarPeloValorAnunciado(motorista, null, AUTOR);
            assertThrows(IllegalStateException.class, () -> frete.aceitarPeloValorAnunciado(motorista, null, AUTOR));
        }

        @Test
        void naoAceitaMotoristaNulo() {
            assertThrows(NullPointerException.class, () -> frete.aceitarPeloValorAnunciado(null, null, AUTOR));
        }

        @Test
        void naoCancelaFreteEntregue() {
            frete.aceitarPeloValorAnunciado(motorista, null, AUTOR);
            frete.iniciarTransporte(AUTOR);
            frete.concluir(AUTOR);
            assertThrows(IllegalStateException.class, () -> frete.cancelar("tarde demais", AUTOR));
        }

        @Test
        @DisplayName("Depois que a carga saiu, não se cancela mais")
        void naoCancelaEmTransito() {
            frete.aceitarPeloValorAnunciado(motorista, null, AUTOR);
            frete.iniciarTransporte(AUTOR);
            assertThrows(IllegalStateException.class, () -> frete.cancelar("desisti", AUTOR));
        }

        @Test
        void naoCancelaDuasVezes() {
            frete.cancelar("Cliente desistiu", AUTOR);
            assertThrows(IllegalStateException.class, () -> frete.cancelar("Outro motivo", AUTOR));
        }
    }

    @Nested
    @DisplayName("Taxa do Fretaí")
    class TaxaDoFretai {

        @Test
        @DisplayName("Sem taxa definida, nada é somado")
        void semTaxa() {
            assertEquals(new BigDecimal("0.00"), frete.taxaSobre(new BigDecimal("180.00")));
        }

        @Test
        @DisplayName("É um percentual do valor, arredondado para o centavo mais próximo")
        void arredonda() {
            frete.definirTaxa(new BigDecimal("3.5"));
            assertEquals(new BigDecimal("43.21"), frete.taxaSobre(new BigDecimal("1234.57")));
        }

        @Test
        @DisplayName("Não muda depois da primeira proposta: vale a que quem contratou viu ao publicar")
        void naoMudaDepoisDaProposta() {
            frete.definirTaxa(new BigDecimal("3"));
            frete.receberProposta(AUTOR);

            assertThrows(IllegalStateException.class, () -> frete.definirTaxa(new BigDecimal("5")));
            assertEquals(new BigDecimal("3"), frete.getTaxaPercentual());
        }
    }

    @Nested
    @DisplayName("Feriado e domingo")
    class FeriadoEDomingo {

        private final LocalDate finados = LocalDate.of(2026, 11, 2);
        private final BigDecimal percentual = new BigDecimal("13.5");

        @Test
        @DisplayName("Dia comum: sem adicional, total = valor oferecido")
        void diaComum() {
            assertFalse(frete.isFeriado());
            assertFalse(frete.isDomingo());
            assertEquals(0, BigDecimal.ZERO.compareTo(frete.getAdicionalFeriado()));
            assertEquals(new BigDecimal("180.00"), frete.getValorTotal());
        }

        @Test
        @DisplayName("Domingo é marcado, mas não gera adicional")
        void domingoSemAdicional() {
            Frete noDomingo = Fixtures.fretePendente(LocalDate.of(2026, 11, 8), new BigDecimal("180.00"));
            assertTrue(noDomingo.isDomingo());
            assertEquals(new BigDecimal("180.00"), noDomingo.getValorTotal());
        }

        @Test
        @DisplayName("Feriado soma 13,5%: R$ 1.500,00 → R$ 202,50 de adicional, R$ 1.702,50 no total")
        void feriadoSomaAdicional() {
            Frete noFeriado = Fixtures.fretePendente(finados, new BigDecimal("1500.00"));
            noFeriado.registrarFeriado("Finados", percentual);

            assertTrue(noFeriado.isFeriado());
            assertEquals("Finados", noFeriado.getNomeFeriado());
            assertEquals(new BigDecimal("202.50"), noFeriado.getAdicionalFeriado());
            assertEquals(new BigDecimal("1702.50"), noFeriado.getValorTotal());
        }

        @Test
        @DisplayName("Adicional é arredondado para o centavo mais próximo")
        void arredondaCentavos() {
            Frete noFeriado = Fixtures.fretePendente(finados, new BigDecimal("99.99"));
            noFeriado.registrarFeriado("Finados", percentual);

            assertEquals(new BigDecimal("13.50"), noFeriado.getAdicionalFeriado());
            assertEquals(new BigDecimal("113.49"), noFeriado.getValorTotal());
        }

        @Test
        @DisplayName("Motorista que não aceita feriado não pode pegar frete de feriado")
        void motoristaQueNaoAceitaFeriado() {
            Frete noFeriado = Fixtures.fretePendente(finados, new BigDecimal("180.00"));
            noFeriado.registrarFeriado("Finados", percentual);
            motorista.definirAceitaFeriado(false);

            RegraNegocioException erro = assertThrows(RegraNegocioException.class, () -> noFeriado.aceitarPeloValorAnunciado(motorista, null, AUTOR));
            assertTrue(erro.getMessage().contains("Finados"));
            assertEquals(StatusFrete.PUBLICADO, noFeriado.getStatus());
        }

        @Test
        @DisplayName("Motorista que não aceita feriado continua pegando frete em dia comum")
        void motoristaQueNaoAceitaFeriadoEmDiaComum() {
            motorista.definirAceitaFeriado(false);
            frete.aceitarPeloValorAnunciado(motorista, null, AUTOR);
            assertEquals(StatusFrete.ACEITO, frete.getStatus());
        }

        @Test
        @DisplayName("Depois de aceito, o feriado (e o preço) não muda mais")
        void naoRegistraFeriadoDepoisDeAceito() {
            frete.aceitarPeloValorAnunciado(motorista, null, AUTOR);
            assertThrows(IllegalStateException.class, () -> frete.registrarFeriado("Finados", percentual));
        }
    }

    @Test
    @DisplayName("Frete pago não é concluído de novo; só volta para ENTREGUE se o Pix do saldo falhar")
    void pagoSoVoltaPeloPixQueFalhou() {
        Frete frete = Fixtures.fretePendente();
        frete.aceitarPeloValorAnunciado(Fixtures.motorista(CategoriaVeiculo.CAMINHAO), null, AUTOR);
        frete.iniciarTransporte(AUTOR);
        assertThrows(IllegalStateException.class, () -> frete.desfazerPagamento(AUTOR), "em trânsito não há o que desfazer");
        frete.concluir(AUTOR);
        frete.registrarPagamento(AUTOR);

        assertThrows(IllegalStateException.class, () -> frete.concluir(AUTOR));
        assertEquals(StatusFrete.PAGO, frete.getStatus());

        frete.desfazerPagamento(AUTOR);
        assertEquals(StatusFrete.ENTREGUE, frete.getStatus());
        assertNull(frete.getPagoEm());
    }

    @Test
    @DisplayName("Cancelamento guarda o motivo")
    void cancelamentoGuardaMotivo() {
        frete.cancelar("Cliente desistiu", AUTOR);
        assertEquals(StatusFrete.CANCELADO, frete.getStatus());
        assertEquals("Cliente desistiu", frete.getMotivoCancelamento());
        assertNotNull(frete.getConcluidoEm());
    }

    @Test
    @DisplayName("Endereço completo é formatado a partir do CEP consultado")
    void enderecoCompleto() {
        String coleta = frete.getPontoColeta().getEnderecoCompleto();
        assertEquals("Praça da Sé, nº 100 (Sala 3) - Sé, São Paulo/SP - CEP: 01001-000 [Ref: Próximo à Catedral]", coleta);
        assertTrue(frete.getPontoEntrega().getEnderecoCompleto().contains("Rio de Janeiro/RJ"));
    }

    @Nested
    @DisplayName("Exigência do rosto na saída")
    class ExigenciaDeRosto {

        @Test
        @DisplayName("Começa desligada")
        void comecaDesligada() {
            assertFalse(frete.isExigirRostoNaSaida());
        }

        @Test
        @DisplayName("Enquanto publicado, o contratante liga e desliga")
        void mudaEnquantoPublicado() {
            frete.definirExigenciaDeRosto(true);
            assertTrue(frete.isExigirRostoNaSaida());

            frete.definirExigenciaDeRosto(false);
            assertFalse(frete.isExigirRostoNaSaida());
        }

        @Test
        @DisplayName("Depois da primeira proposta não muda mais: o motorista propôs sabendo dela")
        void naoMudaDepoisDaProposta() {
            frete.receberProposta(AUTOR);

            RegraNegocioException erro = assertThrows(RegraNegocioException.class,
                    () -> frete.definirExigenciaDeRosto(true));

            assertEquals("A exigência do rosto na saída não muda depois da primeira proposta.", erro.getMessage());
            assertFalse(frete.isExigirRostoNaSaida());
        }

        @Test
        @DisplayName("Depois da proposta, repetir o mesmo valor não é mudança")
        void mesmoValorDepoisDaPropostaPassa() {
            frete.receberProposta(AUTOR);

            assertDoesNotThrow(() -> frete.definirExigenciaDeRosto(false));
        }
    }
}

package br.com.fretai.frete.domain;

import br.com.fretai.endereco.domain.Coordenadas;
import br.com.fretai.endereco.domain.PrecisaoDoPonto;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.support.Fixtures;
import br.com.fretai.usuario.domain.CategoriaVeiculo;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Estadia (Lei 11.442/2007, art. 11)")
class EstadiaTest {

    private static final Autor MOTORISTA = new Autor(UUID.randomUUID(), Papel.MOTORISTA);
    private static final Estadia.Condicoes CONDICOES = new Estadia.Condicoes(new BigDecimal("2.50"), 5, 1.0);
    private static final Instant CHEGADA = Instant.parse("2026-12-14T10:00:00Z");
    /** Longe de qualquer endereço de teste: só vale onde o endereço não tem coordenadas. */
    private static final Coordenadas AQUI = new Coordenadas(-12.97, -38.51);

    private static Estadia comCapacidade(String kg) {
        Estadia e = Estadia.vazia();
        e.fixarCondicoes(kg == null ? null : new BigDecimal(kg), Estadia.BaseCapacidade.VEICULO, CONDICOES);
        return e;
    }

    private static Estadia.Parada parado(Estadia e, Duration tempo) {
        return e.calcular(CHEGADA, CHEGADA.plus(tempo), null);
    }

    @Nested
    @DisplayName("Conta")
    class Conta {

        @Test
        @DisplayName("O total soma a coleta e a entrega, cada uma com as suas 5 h livres")
        void totalDasDuasParadas() {
            Estadia e = comCapacidade("30000");
            assertEquals(0, BigDecimal.ZERO.compareTo(e.total(null, CHEGADA)), "sem chegada marcada, nada a pagar");

            Instant naEntrega = CHEGADA.plus(Duration.ofDays(1));
            Instant entregue = naEntrega.plus(Duration.ofHours(6).plusMinutes(30));
            ReflectionTestUtils.setField(e, "chegadaColetaEm", CHEGADA);
            ReflectionTestUtils.setField(e, "saidaColetaEm", CHEGADA.plus(Duration.ofHours(8).plusMinutes(20)));
            ReflectionTestUtils.setField(e, "chegadaEntregaEm", naEntrega);
            // 4 h na coleta e 2 h na entrega, a R$ 75 por hora. Depois de entregue, o relógio não anda mais.
            assertEquals(new BigDecimal("450.00"), e.total(entregue, entregue.plus(Duration.ofDays(3))));
        }

        @Test
        @DisplayName("Sem capacidade não há conta: o total é nulo, e não zero")
        void totalSemCapacidade() {
            assertNull(comCapacidade(null).total(null, CHEGADA));
        }

        @Test
        @DisplayName("Dentro das 5 h livres não há estadia")
        void dentroDaFranquia() {
            Estadia.Parada p = parado(comCapacidade("30000"), Duration.ofHours(4).plusMinutes(59));
            assertEquals(299, p.minutos());
            assertEquals(0, p.horasCobradas());
            assertEquals(0, new BigDecimal("0.00").compareTo(p.valor()));
        }

        @Test
        @DisplayName("Hora começada conta inteira: 5h01 já cobra uma hora")
        void fracaoContaInteira() {
            Estadia.Parada p = parado(comCapacidade("30000"), Duration.ofHours(5).plusMinutes(1));
            assertEquals(1, p.horasCobradas());
            assertEquals(new BigDecimal("75.00"), p.valor());
        }

        @Test
        @DisplayName("Carreta de 30 t parada 8h20: 4 horas além da franquia, R$ 300,00")
        void exemploDaLei() {
            Estadia.Parada p = parado(comCapacidade("30000"), Duration.ofHours(8).plusMinutes(20));
            assertEquals(4, p.horasCobradas());
            assertEquals(new BigDecimal("300.00"), p.valor());
        }

        @Test
        @DisplayName("Ainda parado: conta até agora, sem saída")
        void emAndamento() {
            Estadia.Parada p = comCapacidade("14000").calcular(CHEGADA, null, CHEGADA.plus(Duration.ofHours(6)));
            assertNull(p.saida());
            assertEquals(1, p.horasCobradas());
            assertEquals(new BigDecimal("35.00"), p.valor());
        }

        @Test
        @DisplayName("Sem capacidade nem peso, mostra o tempo e não inventa valor")
        void semCapacidade() {
            Estadia.Parada p = parado(comCapacidade(null), Duration.ofHours(7));
            assertEquals(2, p.horasCobradas());
            assertNull(p.valor());
        }
    }

    @Nested
    @DisplayName("Cancelado com o motorista parado na coleta")
    class Cancelado {

        private static final Autor EMPRESA = new Autor(UUID.randomUUID(), Papel.EMPRESA);
        private static final Autor CLIENTE = new Autor(UUID.randomUUID(), Papel.CLIENTE);

        /** Utilitário (700 kg) a R$ 2,50 por tonelada: R$ 1,75 por hora além das 5 livres. */
        private Frete parado(Duration tempo) {
            Frete frete = Fixtures.fretePendente();
            frete.aceitarPeloValorAnunciado(Fixtures.motorista(CategoriaVeiculo.UTILITARIO), null, MOTORISTA);
            frete.registrarChegada(AQUI, CONDICOES, MOTORISTA);
            ReflectionTestUtils.setField(frete.getEstadia(), "chegadaColetaEm", Instant.now().minus(tempo));
            return frete;
        }

        @Test
        @DisplayName("Quem contratou cancela: deve a espera até o cancelamento, e o relógio para ali")
        void peloContratante() {
            for (Autor quem : List.of(EMPRESA, CLIENTE)) {
                Frete frete = parado(Duration.ofMinutes(450));

                frete.cancelar("A carga não ficou pronta", quem);

                assertEquals(new BigDecimal("5.25"), frete.estadiaAPagar());
                Estadia.Parada coleta = frete.getEstadia().coleta(Instant.now().plus(Duration.ofDays(2)));
                assertNotNull(coleta.saida());
                assertEquals(3, coleta.horasCobradas());
            }
        }

        @Test
        @DisplayName("O motorista desiste, ou o administrador cancela: ninguém deve estadia")
        void porOutraPessoa() {
            for (Papel papel : List.of(Papel.MOTORISTA, Papel.ADMIN)) {
                Frete frete = parado(Duration.ofMinutes(450));

                frete.cancelar("Problema com o veículo", new Autor(UUID.randomUUID(), papel));

                assertEquals(0, frete.estadiaAPagar().signum());
                assertNotNull(frete.getEstadia().coleta(Instant.now()).saida());
            }
        }

        @Test
        @DisplayName("Dentro das 5 h livres, ou sem chegada marcada: nada a pagar")
        void semEspera() {
            Frete cedo = parado(Duration.ofHours(4));
            cedo.cancelar("Mudou a data", EMPRESA);
            assertEquals(0, cedo.estadiaAPagar().signum());

            Frete semChegada = Fixtures.fretePendente();
            semChegada.cancelar("Mudou a data", CLIENTE);
            assertEquals(0, semChegada.estadiaAPagar().signum());
        }
    }

    @Nested
    @DisplayName("Chegada no frete")
    class Chegada {

        @Test
        @DisplayName("Aceito: marca a coleta, fixa a capacidade do tamanho e a saída fecha a espera")
        void coleta() {
            Frete frete = Fixtures.fretePendente();
            frete.aceitarPeloValorAnunciado(Fixtures.motorista(CategoriaVeiculo.UTILITARIO), null, MOTORISTA);
            int eventos = frete.getEventos().size();

            frete.registrarChegada(AQUI, CONDICOES, MOTORISTA);

            Estadia e = frete.getEstadia();
            assertNotNull(e.getChegadaColetaEm());
            assertEquals(Estadia.BaseCapacidade.CATEGORIA, e.getBase());
            assertEquals(0, new BigDecimal("700").compareTo(e.getCapacidadeKg()));
            assertEquals(5, e.getFranquiaHoras());
            assertEquals(eventos + 1, frete.getEventos().size());
            assertEquals(StatusFrete.ACEITO, frete.getEventos().getLast().getStatusNovo());

            frete.iniciarTransporte(MOTORISTA);
            assertNotNull(e.coleta(Instant.now()).saida());
        }

        @Test
        @DisplayName("Em trânsito: marca a entrega; a segunda marcação é recusada")
        void entrega() {
            Frete frete = Fixtures.fretePendente();
            frete.aceitarPeloValorAnunciado(Fixtures.motorista(CategoriaVeiculo.UTILITARIO), null, MOTORISTA);
            frete.iniciarTransporte(MOTORISTA);

            frete.registrarChegada(AQUI, CONDICOES, MOTORISTA);

            assertNull(frete.getEstadia().getChegadaColetaEm());
            assertNotNull(frete.getEstadia().getChegadaEntregaEm());
            RegraNegocioException erro = assertThrows(RegraNegocioException.class,
                    () -> frete.registrarChegada(AQUI, CONDICOES, MOTORISTA));
            assertTrue(erro.getMessage().contains("já foi registrada"));
        }

        @Test
        @DisplayName("Frete ainda sem motorista não tem chegada")
        void semMotorista() {
            Frete frete = Fixtures.fretePendente();
            assertThrows(RegraNegocioException.class, () -> frete.registrarChegada(AQUI, CONDICOES, MOTORISTA));
        }

        @Test
        @DisplayName("Longe do endereço da coleta: recusa e diz a distância")
        void longeDoEndereco() {
            Frete frete = new Frete(Fixtures.cliente(),
                    new EnderecoFrete(Fixtures.enderecoSaoPaulo(), "100", null, null, new Coordenadas(-23.5503898, -46.633081)),
                    new EnderecoFrete(Fixtures.enderecoRioDeJaneiro(), "50", null, null),
                    "Ana Pereira", "21977776666", "Caixas", new BigDecimal("12.00"), new BigDecimal("180.00"),
                    Fixtures.DIA_COMUM, CategoriaVeiculo.UTILITARIO, TipoCarga.CAIXAS);
            frete.aceitarPeloValorAnunciado(Fixtures.motorista(CategoriaVeiculo.UTILITARIO), null, MOTORISTA);

            RegraNegocioException erro = assertThrows(RegraNegocioException.class,
                    () -> frete.registrarChegada(new Coordenadas(-23.56, -46.65), CONDICOES, MOTORISTA));
            assertTrue(erro.getMessage().contains("km do endereço de coleta"), erro.getMessage());

            frete.registrarChegada(new Coordenadas(-23.5510, -46.6335), CONDICOES, MOTORISTA);
            assertNotNull(frete.getEstadia().getChegadaColetaEm());
        }

        @Test
        @DisplayName("O mapa só achou a rua: quem está noutro trecho dela chega; quem está noutra cidade, não")
        void mapaSemONumero() {
            Coordenadas trechoDaRua = new Coordenadas(-23.5503898, -46.633081, PrecisaoDoPonto.RUA);
            Frete frete = new Frete(Fixtures.cliente(),
                    new EnderecoFrete(Fixtures.enderecoSaoPaulo(), "9000", null, null, trechoDaRua),
                    new EnderecoFrete(Fixtures.enderecoRioDeJaneiro(), "50", null, null),
                    "Ana Pereira", "21977776666", "Caixas", new BigDecimal("12.00"), new BigDecimal("180.00"),
                    Fixtures.DIA_COMUM, CategoriaVeiculo.UTILITARIO, TipoCarga.CAIXAS);
            frete.aceitarPeloValorAnunciado(Fixtures.motorista(CategoriaVeiculo.UTILITARIO), null, MOTORISTA);

            Coordenadas campinas = new Coordenadas(-22.9056, -47.0608);
            assertThrows(RegraNegocioException.class, () -> frete.registrarChegada(campinas, CONDICOES, MOTORISTA));

            Coordenadas cincoKmAdiante = new Coordenadas(-23.5953, -46.633081);
            frete.registrarChegada(cincoKmAdiante, CONDICOES, MOTORISTA);
            assertNotNull(frete.getEstadia().getChegadaColetaEm());
        }
    }
}

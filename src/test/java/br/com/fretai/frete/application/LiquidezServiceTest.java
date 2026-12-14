package br.com.fretai.frete.application;

import br.com.fretai.frete.application.dto.LiquidezResponse.Praca;
import br.com.fretai.frete.domain.FreteParaLiquidez;
import br.com.fretai.frete.domain.StatusFrete;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Conta de liquidez")
class LiquidezServiceTest {

    private static final Instant T0 = Instant.parse("2026-12-01T12:00:00Z");

    private record F(Instant getCriadoEm, Instant getAceitoEm, StatusFrete getStatus, String getCidade, String getUf)
            implements FreteParaLiquidez {
    }

    private static F aceitoEm(int minutos, String cidade) {
        return new F(T0, T0.plus(Duration.ofMinutes(minutos)), StatusFrete.ACEITO, cidade, "BA");
    }

    private static F aberto(StatusFrete status, String cidade) {
        return new F(T0, null, status, cidade, "BA");
    }

    @Test
    @DisplayName("Taxa de aceite, cancelados sem aceite e mediana e p90 do tempo até o aceite")
    void resumo() {
        List<FreteParaLiquidez> fretes = List.of(aceitoEm(10, "Salvador"), aceitoEm(30, "Salvador"),
                aceitoEm(60, "Camaçari"), aceitoEm(600, "Salvador"), aberto(StatusFrete.CANCELADO, "Salvador"),
                aberto(StatusFrete.PUBLICADO, "Camaçari"));

        LiquidezService.Resumo r = LiquidezService.resumir(fretes);

        assertEquals(6, r.publicados());
        assertEquals(4, r.aceitos());
        assertEquals(1, r.canceladosSemAceite());
        assertEquals(new BigDecimal("0.667"), r.taxa());
        assertEquals(30L, r.mediana());
        assertEquals(600L, r.p90());
    }

    @Test
    @DisplayName("Sem frete no período: nada de divisão por zero")
    void vazio() {
        LiquidezService.Resumo r = LiquidezService.resumir(List.of());
        assertEquals(0, r.publicados());
        assertNull(r.taxa());
        assertNull(r.mediana());
    }

    @Test
    @DisplayName("Praças pela cidade de coleta, da que mais publica para a que menos")
    void pracas() {
        List<Praca> pracas = LiquidezService.porPraca(List.of(aceitoEm(5, "Camaçari"), aberto(StatusFrete.PUBLICADO, "Salvador"),
                aceitoEm(5, "Salvador"), aberto(StatusFrete.PUBLICADO, "Salvador")));

        assertEquals("Salvador", pracas.get(0).cidade());
        assertEquals(3, pracas.get(0).publicados());
        assertEquals(1, pracas.get(0).aceitos());
        assertEquals(new BigDecimal("0.333"), pracas.get(0).taxaAceite());
        assertEquals("Camaçari", pracas.get(1).cidade());
    }
}

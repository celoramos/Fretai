package br.com.fretai.precificacao.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("Validade da tabela de piso ANTT")
class NormaPisoTest {

    private final NormaPiso norma = new NormaPiso("Portaria SUROC nº 22/2026, Tabela A",
            LocalDate.of(2026, 9, 30), new BigDecimal("7.33"));

    @Test
    @DisplayName("Próxima revisão semestral: 20/01 ou 20/07 depois do início da vigência")
    void proximaRevisao() {
        assertEquals(LocalDate.of(2027, 1, 20), NormaPiso.proximaRevisaoDepoisDe(LocalDate.of(2026, 9, 30)));
        assertEquals(LocalDate.of(2026, 7, 20), NormaPiso.proximaRevisaoDepoisDe(LocalDate.of(2026, 1, 20)));
        assertEquals(LocalDate.of(2026, 1, 20), NormaPiso.proximaRevisaoDepoisDe(LocalDate.of(2026, 1, 19)));
        assertEquals(LocalDate.of(2027, 1, 20), NormaPiso.proximaRevisaoDepoisDe(LocalDate.of(2026, 7, 20)));
    }

    @Test
    @DisplayName("Vencida só depois do dia-limite")
    void vencida() {
        assertFalse(norma.situacao(LocalDate.of(2027, 1, 20)).revisaoVencida());
        assertTrue(norma.situacao(LocalDate.of(2027, 1, 21)).revisaoVencida());
        assertTrue(norma.situacao(LocalDate.of(2027, 1, 21)).precisaAtualizar());
    }

    @Test
    @DisplayName("Gatilho do diesel: variação de 5% ou mais, para cima ou para baixo")
    void gatilhoDiesel() {
        LocalDate hoje = LocalDate.of(2026, 12, 1);
        assertNull(norma.situacao(hoje).variacaoDiesel());

        norma.observarDiesel(new BigDecimal("7.69"), hoje); // +4,91%
        assertFalse(norma.situacao(hoje).gatilhoDiesel());

        norma.observarDiesel(new BigDecimal("7.70"), hoje); // +5,05%
        assertTrue(norma.situacao(hoje).gatilhoDiesel());

        norma.observarDiesel(new BigDecimal("6.96"), hoje); // −5,05%
        assertTrue(norma.situacao(hoje).gatilhoDiesel());
        assertEquals(new BigDecimal("-0.0505"), norma.situacao(hoje).variacaoDiesel());
    }

    @Test
    @DisplayName("Norma nova zera o diesel observado")
    void trocar() {
        norma.observarDiesel(new BigDecimal("7.70"), LocalDate.of(2026, 12, 1));
        norma.trocar("Portaria SUROC nº 30/2026", LocalDate.of(2026, 12, 5), new BigDecimal("7.70"));
        assertFalse(norma.situacao(LocalDate.of(2026, 12, 6)).gatilhoDiesel());
        assertThrows(IllegalArgumentException.class, () -> norma.trocar(" ", LocalDate.now(), BigDecimal.ONE));
        assertThrows(IllegalArgumentException.class,
                () -> norma.trocar("X", LocalDate.now(), BigDecimal.ZERO));
    }
}

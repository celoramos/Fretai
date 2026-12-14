package br.com.fretai.precificacao.application.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Preço médio do diesel S10 publicado pela ANP (levantamento semanal), para o gatilho de 5%.
 *
 * @param data fim da semana do levantamento
 */
public record DieselObservadoRequest(
        @NotNull @Positive @Digits(integer = 4, fraction = 2) BigDecimal preco,
        @NotNull @PastOrPresent LocalDate data) {
}

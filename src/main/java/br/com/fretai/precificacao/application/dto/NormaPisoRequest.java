package br.com.fretai.precificacao.application.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Tabela nova da ANTT carregada: depois de atualizar os coeficientes, o administrador registra
 * de qual norma eles vieram.
 *
 * @param dieselReferencia Pcomb da norma, em R$/L (ex.: 7.33)
 */
public record NormaPisoRequest(
        @NotBlank(message = "Informe a norma da ANTT.") @Size(max = 200) String norma,
        @NotNull(message = "Informe desde quando a tabela vale.") LocalDate vigenteDesde,
        @NotNull @Positive @Digits(integer = 4, fraction = 2) BigDecimal dieselReferencia) {
}

package br.com.fretai.precificacao.application.dto;

import br.com.fretai.precificacao.domain.TipoCargaAntt;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.math.BigDecimal;

/**
 * Calculadora do caminhoneiro: "esse frete paga a viagem?".
 * Tipo de carga e eixos são opcionais; com eles, a resposta inclui o piso ANTT.
 *
 * <p>Todo número tem limite de dígitos: "1e999999999" cabe em onze letras e custaria gigabytes na conta.
 */
public record CalculoFreteRequest(
        @NotNull(message = "A distância é obrigatória.")
        @Positive(message = "A distância deve ser maior que zero.")
        @DecimalMax(value = "10000", message = "Distância acima de 10.000 km.")
        @Digits(integer = 5, fraction = 3, message = "Distância com no máximo 3 casas decimais.")
        BigDecimal distanciaKm,

        @NotNull(message = "O consumo (km/l) é obrigatório.")
        @Positive(message = "O consumo deve ser maior que zero.")
        @Digits(integer = 3, fraction = 3, message = "Consumo com no máximo 3 casas decimais.")
        BigDecimal consumoKmPorLitro,

        @NotNull(message = "O preço do diesel é obrigatório.")
        @Positive(message = "O preço do diesel deve ser maior que zero.")
        @Digits(integer = 4, fraction = 3, message = "Preço com no máximo 3 casas decimais.")
        BigDecimal precoDieselLitro,

        @PositiveOrZero @Digits(integer = 10, fraction = 2, message = "Valor com no máximo 2 casas decimais.")
        BigDecimal pedagio,
        @PositiveOrZero @Digits(integer = 10, fraction = 2, message = "Valor com no máximo 2 casas decimais.")
        BigDecimal outrosCustos,

        TipoCargaAntt tipoCargaAntt,

        @Min(value = 2, message = "De 2 a 9 eixos.") @Max(value = 9, message = "De 2 a 9 eixos.")
        Integer numeroEixos,

        @Positive @Digits(integer = 10, fraction = 2, message = "Valor com no máximo 2 casas decimais.")
        BigDecimal valorOferecido) {
}

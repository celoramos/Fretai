package br.com.fretai.entrega.application.dto;

import br.com.fretai.entrega.domain.Canhoto;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** @param valorMotorista quanto do saldo vai para o motorista quando a contestação procede; o resto volta ao contratante */
public record ResolucaoRequest(
        @NotNull(message = "Informe a resolução.") Canhoto.Resolucao resolucao,
        @PositiveOrZero(message = "O valor não pode ser negativo.")
        @Digits(integer = 10, fraction = 2, message = "Informe o valor em reais e centavos.") BigDecimal valorMotorista,
        @Size(max = 500) String observacao) {
}

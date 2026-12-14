package br.com.fretai.pagamento.application.dto;

import jakarta.validation.constraints.NotNull;
import java.time.YearMonth;

/** Meses inteiros, de {@code de} até {@code ate}, inclusive. */
public record ComprovanteRendaRequest(
        @NotNull(message = "Informe o mês de início (AAAA-MM).") YearMonth de,
        @NotNull(message = "Informe o mês final (AAAA-MM).") YearMonth ate) {
}

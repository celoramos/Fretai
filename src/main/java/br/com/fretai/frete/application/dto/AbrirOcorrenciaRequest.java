package br.com.fretai.frete.application.dto;

import br.com.fretai.frete.domain.TipoOcorrencia;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** A posição é opcional: no roubo, o motorista pode não estar mais onde aconteceu. */
public record AbrirOcorrenciaRequest(@NotNull TipoOcorrencia tipo, @NotBlank @Size(max = 1000) String descricao,
                                     @DecimalMin("-90") @DecimalMax("90") Double latitude,
                                     @DecimalMin("-180") @DecimalMax("180") Double longitude) {
}

package br.com.fretai.frete.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ResolverOcorrenciaRequest(@NotBlank @Size(max = 1000) String resolucao) {
}

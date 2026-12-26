package br.com.fretai.auth.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ConfirmacaoEmailRequest(
        @NotBlank(message = "Informe o token do link.")
        @Size(max = 100) String token) {
}

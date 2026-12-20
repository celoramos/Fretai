package br.com.fretai.auth.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** A credencial (ID token) que o botão do Google entrega ao navegador. */
public record GoogleLoginRequest(
        @NotBlank(message = "A credencial do Google é obrigatória.")
        @Size(max = 4096) String credencial) {
}

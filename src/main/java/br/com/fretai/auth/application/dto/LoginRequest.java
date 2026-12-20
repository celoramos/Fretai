package br.com.fretai.auth.application.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
        @NotBlank(message = "O e-mail é obrigatório.")
        @Email(message = "Formato de e-mail inválido.")
        @Size(max = 255, message = "E-mail longo demais.")
        String email,

        @NotBlank(message = "A senha é obrigatória.")
        @Size(max = 72) String senha) {
}

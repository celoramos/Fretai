package br.com.fretai.empresa.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** A empresa lê o motivo: escreva para ela (ex.: "O telefone não é da empresa."). */
public record RecusaEmpresaRequest(
        @NotBlank(message = "Diga à empresa por que o cadastro foi recusado.")
        @Size(max = 300, message = "O motivo tem até 300 caracteres.")
        String motivo) {
}

package br.com.fretai.identidade.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** O motorista lê o motivo: escreva para ele (ex.: "A CNH é de outra pessoa."). */
public record RecusaIdentidadeRequest(
        @NotBlank(message = "Diga ao motorista por que o rosto foi recusado.")
        @Size(max = 300, message = "O motivo tem até 300 caracteres.")
        String motivo) {
}

package br.com.fretai.usuario.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Trocar a chave muda para onde vai o pagamento, então pede prova de que é o dono da conta: a senha atual,
 * ou, na conta que só entra pelo Google, uma credencial nova da mesma conta Google.
 */
public record ChavePixRequest(
        @NotBlank(message = "Informe a chave Pix.")
        @Size(max = 77) String chavePix,
        @Size(max = 72) String senhaAtual,
        @Size(max = 4096) String credencialGoogle) {
}

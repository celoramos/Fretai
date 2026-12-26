package br.com.fretai.usuario.application.dto;

import jakarta.validation.constraints.Size;

/** Não há como desfazer pelo app, então pede a mesma prova da troca da chave Pix: a senha, ou o Google. */
public record EncerrarContaRequest(
        @Size(max = 72) String senhaAtual,
        @Size(max = 4096) String credencialGoogle) {
}

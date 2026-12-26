package br.com.fretai.usuario.domain;

import java.util.UUID;

/** Publicado no cadastro de qualquer pessoa, ainda dentro da transação. O módulo de autenticação manda o link do e-mail. */
public record ContaCriada(UUID usuarioId) {
}

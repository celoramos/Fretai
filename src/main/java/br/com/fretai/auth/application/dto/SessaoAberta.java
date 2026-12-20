package br.com.fretai.auth.application.dto;

/** O que sai de um login ou renovação: {@code tokens} vai no corpo; o refresh token, só no cookie httpOnly. */
public record SessaoAberta(TokensResponse tokens, String refreshToken) {
}

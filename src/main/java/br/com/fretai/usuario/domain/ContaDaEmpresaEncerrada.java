package br.com.fretai.usuario.domain;

import java.util.UUID;

/** Quem representa a empresa fechou a conta, ainda dentro da transação: a empresa sai junto. */
public record ContaDaEmpresaEncerrada(UUID empresaId) {
}

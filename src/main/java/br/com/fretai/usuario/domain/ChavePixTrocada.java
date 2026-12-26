package br.com.fretai.usuario.domain;

import java.util.UUID;

/** O motorista passou a receber em outra chave. A chave não vai no evento: quem avisa não precisa dela. */
public record ChavePixTrocada(UUID motoristaId) {
}

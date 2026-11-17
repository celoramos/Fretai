package br.com.fretai.usuario.domain;

import java.util.UUID;

/**
 * Publicado quando o motorista desativa a conta, ainda dentro da transação. O módulo de identidade ouve e apaga
 * a selfie e o rosto guardados: dado biométrico não fica depois de a pessoa sair.
 */
public record MotoristaDesativado(UUID motoristaId) {
}

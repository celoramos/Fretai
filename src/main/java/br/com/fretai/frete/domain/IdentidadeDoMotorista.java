package br.com.fretai.frete.domain;

import java.util.UUID;

/**
 * O rosto do motorista foi conferido? Quem sabe disso é o módulo de identidade; o frete só pergunta, sem
 * depender dele.
 */
public interface IdentidadeDoMotorista {

    /** Pode mandar proposta, receber proposta e fechar frete. */
    boolean podeNegociar(UUID motoristaId);
}

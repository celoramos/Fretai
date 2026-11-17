package br.com.fretai.frete.domain;

import java.util.UUID;

/**
 * O rosto do motorista foi conferido? Quem sabe disso é o módulo de identidade; o frete só pergunta, sem
 * depender dele.
 */
public interface IdentidadeDoMotorista {

    /** Pode mandar proposta, receber proposta e fechar frete. */
    boolean podeNegociar(UUID motoristaId);

    /** Nos fretes que pedem o rosto na saída: a selfie deste motorista bateu há pouco e libera o "iniciar viagem". */
    boolean saidaConferida(UUID freteId, UUID motoristaId);

    /** Alguma selfie da saída não bateu (ou o serviço caiu): o contratante pode liberar na mão. */
    boolean saidaNaoConferida(UUID freteId);
}

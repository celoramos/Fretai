package br.com.fretai.identidade.domain;

import java.util.UUID;

/** O que acontece no módulo de identidade e outros módulos querem saber. */
public final class EventosIdentidade {

    private EventosIdentidade() {
    }

    /** Um administrador conferiu o rosto e a CNH: o motorista já pode negociar. */
    public record CadastroAprovado(UUID motoristaId) {
    }

    /** O motorista lê o motivo e pode mandar de novo. */
    public record CadastroRecusado(UUID motoristaId, String motivo) {
    }

    /** A primeira selfie da saída deste frete não bateu (ou o serviço estava fora): o contratante é avisado. */
    public record SaidaNaoConferida(UUID freteId, UUID motoristaId) {
    }
}

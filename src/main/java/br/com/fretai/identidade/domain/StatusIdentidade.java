package br.com.fretai.identidade.domain;

public enum StatusIdentidade {
    /** O rosto bateu com a CNH (na hora ou na revisão): o motorista pode negociar fretes. */
    APROVADA,
    /** Não bateu, ou faltou rosto na CNH: espera um administrador olhar a CNH e a selfie. */
    EM_REVISAO,
    /** O administrador recusou. O motorista lê o motivo e pode enviar de novo. */
    RECUSADA
}

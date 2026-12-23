package br.com.fretai.shared.exception;

/**
 * Vira HTTP 422 com {@code codigo: "IDENTIDADE_NECESSARIA"}: o motorista ainda não tem o rosto conferido. O front
 * usa o código para levar o motorista ao cadastro facial no Perfil.
 */
public class IdentidadeNecessariaException extends RuntimeException {

    /** Serve a quem não enviou e a quem está esperando a resposta. */
    public static final String PARA_O_MOTORISTA =
            "Para negociar fretes, seu rosto e sua CNH precisam estar conferidos. Envie ou acompanhe pelo Perfil.";
    public static final String PARA_O_CONTRATANTE =
            "Este motorista ainda não conferiu o rosto no Fretaí: ele só negocia depois disso.";

    public IdentidadeNecessariaException(String mensagem) {
        super(mensagem);
    }
}

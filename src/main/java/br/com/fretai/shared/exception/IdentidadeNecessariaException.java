package br.com.fretai.shared.exception;

/**
 * Vira HTTP 422 com {@code codigo: "IDENTIDADE_NECESSARIA"}: o motorista ainda não tem o rosto conferido. O front
 * usa o código para levar o motorista ao cadastro facial no Perfil.
 */
public class IdentidadeNecessariaException extends RuntimeException {

    public static final String PARA_O_MOTORISTA = "Confira seu rosto no Perfil antes de negociar fretes.";
    public static final String PARA_O_CONTRATANTE =
            "Este motorista ainda não conferiu o rosto no Fretaí: ele só negocia depois disso.";

    public IdentidadeNecessariaException(String mensagem) {
        super(mensagem);
    }
}

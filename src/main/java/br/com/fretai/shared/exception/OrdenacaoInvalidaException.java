package br.com.fretai.shared.exception;

/** {@code ?sort=} por um campo que a lista não aceita. */
public class OrdenacaoInvalidaException extends RuntimeException {

    public OrdenacaoInvalidaException(String campo) {
        super("Não é possível ordenar por \"" + campo + "\".");
    }
}

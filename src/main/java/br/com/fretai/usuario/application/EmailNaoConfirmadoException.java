package br.com.fretai.usuario.application;

import br.com.fretai.shared.exception.RegraNegocioException;

/** Tentou pedir, publicar ou fechar um frete sem ter aberto o link do cadastro. */
public class EmailNaoConfirmadoException extends RegraNegocioException {

    public EmailNaoConfirmadoException() {
        super("Confirme o seu e-mail", "Abra o link que mandamos para o seu e-mail e tente de novo.");
    }
}

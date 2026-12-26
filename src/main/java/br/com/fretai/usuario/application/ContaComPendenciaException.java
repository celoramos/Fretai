package br.com.fretai.usuario.application;

import br.com.fretai.shared.exception.RegraNegocioException;

/** Tentou fechar a conta com frete ou dinheiro em aberto. */
public class ContaComPendenciaException extends RegraNegocioException {

    public ContaComPendenciaException(String pendencia) {
        super("Conta com pendência", pendencia);
    }
}

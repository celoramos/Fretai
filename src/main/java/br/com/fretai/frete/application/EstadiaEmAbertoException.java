package br.com.fretai.frete.application;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.shared.exception.RegraNegocioException;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

/** Quem deve o tempo parado de um frete tentou publicar outro. */
public class EstadiaEmAbertoException extends RegraNegocioException {

    public EstadiaEmAbertoException(Frete devido) {
        super("Estadia em aberto", "Falta pagar " + reais(devido.estadiaAPagar()) + " de estadia do frete "
                + devido.getPontoColeta().getCidade() + " → " + devido.getPontoEntrega().getCidade()
                + ". Pague o Pix dela para publicar outro frete.");
    }

    private static String reais(BigDecimal valor) {
        return NumberFormat.getCurrencyInstance(Locale.of("pt", "BR")).format(valor);
    }
}

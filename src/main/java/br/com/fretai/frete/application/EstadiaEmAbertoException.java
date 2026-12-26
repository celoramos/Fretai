package br.com.fretai.frete.application;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.shared.exception.RegraNegocioException;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

/** Quem deve o tempo parado de um frete tentou publicar outro. */
public class EstadiaEmAbertoException extends RegraNegocioException {

    public EstadiaEmAbertoException(Frete devido) {
        super("Estadia em aberto", divida(devido) + " Pague o Pix dela para publicar outro frete.");
    }

    /** Quanto falta e de qual frete, para quem também precisa dizer isso noutra hora. */
    public static String divida(Frete devido) {
        return "Falta pagar " + reais(devido.estadiaAPagar()) + " de estadia do frete "
                + devido.getPontoColeta().getCidade() + " → " + devido.getPontoEntrega().getCidade() + ".";
    }

    private static String reais(BigDecimal valor) {
        return NumberFormat.getCurrencyInstance(Locale.of("pt", "BR")).format(valor);
    }
}

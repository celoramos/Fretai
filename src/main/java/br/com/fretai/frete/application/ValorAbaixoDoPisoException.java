package br.com.fretai.frete.application;

import br.com.fretai.precificacao.domain.PisoMinimo;
import br.com.fretai.shared.exception.RegraNegocioException;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

/**
 * Frete de empresa com valor abaixo do piso mínimo da ANTT. A Lei 13.703/2018 proíbe contratar abaixo
 * dele e manda o contratante indenizar o motorista em duas vezes a diferença: o Fretaí não fecha o negócio.
 */
public class ValorAbaixoDoPisoException extends RegraNegocioException {

    public ValorAbaixoDoPisoException(BigDecimal valor, PisoMinimo piso) {
        super("Abaixo do piso ANTT", "O valor de " + reais(valor) + " fica abaixo do piso mínimo da ANTT para esta "
                + "viagem: " + reais(piso.valor()) + " (" + piso.numeroEixos() + " eixos, " + piso.fonte()
                + "). Pela Lei 13.703/2018, o frete não pode ser contratado por menos que isso.");
    }

    private static String reais(BigDecimal valor) {
        return NumberFormat.getCurrencyInstance(Locale.forLanguageTag("pt-BR")).format(valor);
    }
}

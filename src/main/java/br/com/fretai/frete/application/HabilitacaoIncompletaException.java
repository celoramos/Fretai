package br.com.fretai.frete.application;

import br.com.fretai.shared.exception.RegraNegocioException;
import java.util.List;

/** Motorista sem a habilitação ANTT completa tentou negociar um frete de empresa. */
public class HabilitacaoIncompletaException extends RegraNegocioException {

    public HabilitacaoIncompletaException(List<String> pendentes, boolean ehOProprio) {
        super("Habilitação ANTT incompleta", ehOProprio
                ? "Frete de empresa pede a habilitação completa. Falta: " + String.join("; ", pendentes)
                        + ". Resolva no seu perfil, em Habilitação."
                : "Este motorista ainda não completou a habilitação ANTT (falta: " + String.join("; ", pendentes)
                        + ") e não pode fechar frete de empresa.");
    }
}

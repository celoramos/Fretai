package br.com.fretai.empresa.domain;

import br.com.fretai.shared.exception.RegraNegocioException;

/** A empresa tentou publicar antes de um administrador aprovar o cadastro. */
public class EmpresaNaoAprovadaException extends RegraNegocioException {

    private EmpresaNaoAprovadaException(String titulo, String detalhe) {
        super(titulo, detalhe);
    }

    static EmpresaNaoAprovadaException emAnalise() {
        return new EmpresaNaoAprovadaException("Cadastro em análise",
                "Estamos conferindo se o CNPJ é mesmo da sua empresa. Avisamos no WhatsApp quando você puder publicar.");
    }

    static EmpresaNaoAprovadaException recusada(String motivo) {
        return new EmpresaNaoAprovadaException("Cadastro não aprovado",
                "Motivo: " + motivo + " Em Empresa, você pode pedir outra análise.");
    }
}

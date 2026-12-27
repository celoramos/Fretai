package br.com.fretai.frete.application;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * A taxa do Fretaí, em % do valor combinado: entra no Pix de quem contrata, e o motorista recebe o combinado
 * inteiro. Vazia, ninguém paga. O percentual é gravado no frete quando ele é publicado ({@link Frete#definirTaxa}).
 */
@Component
public class TaxaDoServico {

    private static final BigDecimal CEM = BigDecimal.valueOf(100);

    private final BigDecimal empresa;
    private final BigDecimal pessoaFisica;

    public TaxaDoServico(@Value("${fretai.taxa.empresa-percentual:}") String empresa,
                         @Value("${fretai.taxa.pessoa-fisica-percentual:}") String pessoaFisica) {
        this.empresa = percentual("FRETAI_TAXA_EMPRESA", empresa);
        this.pessoaFisica = percentual("FRETAI_TAXA_PESSOA_FISICA", pessoaFisica);
    }

    public BigDecimal de(Frete frete) {
        return frete.getEmpresa() != null ? empresa : pessoaFisica;
    }

    /** Para a tela dizer a taxa antes de publicar ou pedir. */
    public BigDecimal de(UsuarioLogado quem) {
        return switch (quem.papel()) {
            case EMPRESA -> empresa;
            case CLIENTE -> pessoaFisica;
            case MOTORISTA, ADMIN -> BigDecimal.ZERO;
        };
    }

    private static BigDecimal percentual(String variavel, String texto) {
        if (texto.isBlank()) {
            return BigDecimal.ZERO;
        }
        try {
            BigDecimal valor = new BigDecimal(texto.trim());
            if (valor.signum() >= 0 && valor.compareTo(CEM) <= 0 && valor.scale() <= 2) {
                return valor;
            }
        } catch (NumberFormatException e) {
            // Cai no mesmo erro abaixo, que diz o que corrigir.
        }
        throw new IllegalStateException(variavel
                + " tem de ser um número de 0 a 100, com ponto e até duas casas (ex.: 2.5). Recebido: " + texto);
    }
}

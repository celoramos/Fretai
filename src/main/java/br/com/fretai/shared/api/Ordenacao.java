package br.com.fretai.shared.api;

import br.com.fretai.shared.exception.OrdenacaoInvalidaException;
import java.util.Set;
import org.springframework.data.domain.Pageable;

/**
 * Por quais campos cada lista aceita {@code ?sort=}. Sem isto o Spring ordena por qualquer propriedade da
 * entidade, inclusive as que a resposta esconde e as de outras tabelas, e a ordem das linhas conta o valor delas.
 */
public final class Ordenacao {

    private Ordenacao() {
    }

    /** @throws OrdenacaoInvalidaException se algum campo pedido não está na lista */
    public static Pageable permitir(Pageable pagina, String... campos) {
        Set<String> aceitos = Set.of(campos);
        pagina.getSort().forEach(ordem -> {
            if (!aceitos.contains(ordem.getProperty())) {
                throw new OrdenacaoInvalidaException(ordem.getProperty());
            }
        });
        return pagina;
    }
}

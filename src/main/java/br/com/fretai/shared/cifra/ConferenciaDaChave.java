package br.com.fretai.shared.cifra;

import org.springframework.beans.factory.InitializingBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Abre um CPF do banco a cada subida. Com a {@code FRETAI_DADOS_CHAVE} trocada por engano, a aplicação subiria sem ler
 * ninguém e gravaria os cadastros novos com a chave errada: duas chaves misturadas na mesma coluna. Melhor não subir.
 */
@Component
public class ConferenciaDaChave implements InitializingBean {

    private final JdbcTemplate jdbc;
    private final CifraDeDados cifra;

    public ConferenciaDaChave(JdbcTemplate jdbc, CifraDeDados cifra) {
        this.jdbc = jdbc;
        this.cifra = cifra;
    }

    /** O Spring Boot só cria o JdbcTemplate depois do Flyway: aqui a coluna já está cifrada. */
    @Override
    public void afterPropertiesSet() {
        jdbc.queryForList("SELECT cpf FROM usuario LIMIT 1", String.class)
                .forEach(cpf -> cifra.decifrar(cpf, CpfCifrado.CAMPO));
    }
}

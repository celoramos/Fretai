package br.com.fretai.shared.cifra;

import br.com.fretai.support.Postgis;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** O banco de antes tem CPF e chave Pix em claro: a V32 cifra cada um no lugar, sem perder nem misturar linha. */
@DisplayName("Migração que cifra os dados que já existiam")
class CifraDosDadosExistentesTest {

    private static final String ANA = "00000000-0000-0000-0000-00000000000a";
    private static final String BRUNO = "00000000-0000-0000-0000-00000000000b";
    private static final String CARLA = "00000000-0000-0000-0000-00000000000c";

    private final CifraDeDados cifra = new CifraDeDados(CifraDeDadosTest.chave(7));

    @Test
    @DisplayName("No H2")
    void h2() throws SQLException {
        verificar("jdbc:h2:mem:cifra-existentes;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", "", "h2");
    }

    @Test
    @EnabledIf("temDocker")
    @DisplayName("No PostgreSQL")
    void postgres() throws SQLException {
        try (PostgreSQLContainer banco = Postgis.container()) {
            banco.start();
            verificar(banco.getJdbcUrl(), banco.getUsername(), banco.getPassword(), "postgresql");
        }
    }

    static boolean temDocker() {
        return DockerClientFactory.instance().isDockerAvailable();
    }

    private void verificar(String url, String usuario, String senha, String vendor) throws SQLException {
        FluentConfiguration flyway = Flyway.configure().dataSource(url, usuario, senha)
                .locations("classpath:db/migration", "classpath:db/vendor/" + vendor)
                .javaMigrations(new V32__cifra_cpf_e_chave_pix(cifra));
        flyway.target("31").load().migrate();

        try (Connection conexao = DriverManager.getConnection(url, usuario, senha); Statement sql = conexao.createStatement()) {
            inserirUsuario(sql, ANA, "52998224725", "ana");
            inserirUsuario(sql, BRUNO, "11144477735", "bruno");
            inserirUsuario(sql, CARLA, "39053344705", "carla");
            sql.execute("INSERT INTO motorista (id, tipo_veiculo, placa, chave_pix) VALUES "
                    + "('" + BRUNO + "', 'CAMINHAO', 'BRU1A11', 'bruno@email.com'), ('" + CARLA + "', 'CAMINHAO', 'CAR1A11', NULL)");

            flyway.target("32").load().migrate();

            assertEquals("52998224725", cifra.decifrar(ler(sql, "usuario", "cpf", ANA), "cpf"));
            assertEquals("11144477735", cifra.decifrar(ler(sql, "usuario", "cpf", BRUNO), "cpf"));
            assertEquals("bruno@email.com", cifra.decifrar(ler(sql, "motorista", "chave_pix", BRUNO), "chave-pix"));
            assertNull(ler(sql, "motorista", "chave_pix", CARLA), "quem não tem chave continua sem");

            // A coluna continua única: o mesmo CPF cifra para o mesmo valor, e o banco recusa a segunda conta.
            String deNovo = new CpfCifrado(cifra).convertToDatabaseColumn("52998224725");
            assertEquals(ler(sql, "usuario", "cpf", ANA), deNovo);
            assertNotEquals(ler(sql, "usuario", "cpf", BRUNO), deNovo);
            assertThrows(SQLException.class,
                    () -> inserirUsuario(sql, "00000000-0000-0000-0000-00000000000d", deNovo, "dario"));

            // Na próxima subida, a chave certa abre; outra chave para a aplicação antes de gravar com ela.
            JdbcTemplate jdbc = new JdbcTemplate(new DriverManagerDataSource(url, usuario, senha));
            assertDoesNotThrow(() -> new ConferenciaDaChave(jdbc, cifra).afterPropertiesSet());
            CifraDeDados outra = new CifraDeDados(CifraDeDadosTest.chave(8));
            assertThrows(IllegalStateException.class, () -> new ConferenciaDaChave(jdbc, outra).afterPropertiesSet());

            // A maior chave que a coluna antiga aceitava (77 caracteres de 3 bytes) ainda cabe depois de cifrada.
            String maior = new ChavePixCifrada(cifra).convertToDatabaseColumn("€".repeat(77));
            sql.execute("UPDATE motorista SET chave_pix = '" + maior + "' WHERE id = '" + CARLA + "'");
        }
    }

    private static void inserirUsuario(Statement sql, String id, String cpf, String nome) throws SQLException {
        sql.execute("INSERT INTO usuario (id, cpf, nome, email, telefone, criado_em) VALUES ('" + id + "', '" + cpf
                + "', '" + nome + "', '" + nome + "@email.com', '71999990000', CURRENT_TIMESTAMP)");
    }

    private static String ler(Statement sql, String tabela, String coluna, String id) throws SQLException {
        try (ResultSet linha = sql.executeQuery("SELECT " + coluna + " FROM " + tabela + " WHERE id = '" + id + "'")) {
            assertTrue(linha.next());
            return linha.getString(1);
        }
    }
}

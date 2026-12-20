package br.com.fretai.shared.cifra;

import jakarta.persistence.AttributeConverter;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.springframework.stereotype.Component;

/**
 * Cifra os CPFs e as chaves Pix que já estão no banco. É Java, e não SQL, porque a chave não está no banco: fica fora
 * de {@code db/migration}, e o Flyway a recebe por ser um bean. O nome da classe é a versão.
 *
 * <p>Não tem volta sem a chave: uma versão anterior do app não lê as colunas depois daqui.
 */
@Component
@SuppressWarnings("java:S101") // O nome segue o padrão do Flyway.
public class V32__cifra_cpf_e_chave_pix extends BaseJavaMigration {

    private final CifraDeDados cifra;

    public V32__cifra_cpf_e_chave_pix(CifraDeDados cifra) {
        this.cifra = cifra;
    }

    @Override
    public void migrate(Context contexto) throws SQLException {
        Connection conexao = contexto.getConnection();
        cifrar(conexao, "usuario", "cpf", 100, new CpfCifrado(cifra));
        // 77 caracteres de até 3 bytes, mais o IV e a tag, em base64: 351.
        cifrar(conexao, "motorista", "chave_pix", 400, new ChavePixCifrada(cifra));
        cifrar(conexao, "pagamento", "chave_pix_destino", 400, new ChavePixCifrada(cifra));
    }

    /** Tabela e coluna são as constantes acima, nunca dado de fora. */
    private static void cifrar(Connection conexao, String tabela, String coluna, int tamanho,
                               AttributeConverter<String, String> conversor) throws SQLException {
        Map<UUID, String> claros = new LinkedHashMap<>();
        try (Statement sql = conexao.createStatement()) {
            sql.execute("ALTER TABLE " + tabela + " ALTER COLUMN " + coluna + " SET DATA TYPE VARCHAR(" + tamanho + ")");
            try (ResultSet linhas = sql.executeQuery(
                    "SELECT id, " + coluna + " FROM " + tabela + " WHERE " + coluna + " IS NOT NULL")) {
                while (linhas.next()) {
                    claros.put(linhas.getObject(1, UUID.class), linhas.getString(2));
                }
            }
        }
        try (PreparedStatement grava = conexao.prepareStatement(
                "UPDATE " + tabela + " SET " + coluna + " = ? WHERE id = ?")) {
            for (Map.Entry<UUID, String> linha : claros.entrySet()) {
                grava.setString(1, conversor.convertToDatabaseColumn(linha.getValue()));
                grava.setObject(2, linha.getKey());
                grava.addBatch();
            }
            grava.executeBatch();
        }
    }
}

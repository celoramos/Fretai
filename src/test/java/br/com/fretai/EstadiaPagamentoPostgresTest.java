package br.com.fretai;

import br.com.fretai.support.Postgis;
import org.junit.jupiter.api.DisplayName;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Os mesmos testes no PostgreSQL. O índice que deixa um frete com uma cobrança só de cada finalidade é parcial, e o H2
 * não tem: lá, a estadia passava, e aqui a segunda cobrança do frete era recusada. Pulado sem Docker.
 */
@Testcontainers(disabledWithoutDocker = true)
@DisplayName("Estadia no PostgreSQL real")
class EstadiaPagamentoPostgresTest extends EstadiaPagamentoIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = Postgis.container();
}

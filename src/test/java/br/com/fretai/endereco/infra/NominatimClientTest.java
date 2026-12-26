package br.com.fretai.endereco.infra;

import br.com.fretai.endereco.domain.Coordenadas;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.PrecisaoDoPonto;
import br.com.fretai.support.ServidorHttpFalso;
import java.time.Duration;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Nominatim: geocodificação")
class NominatimClientTest {

    private static final Endereco SE = new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP");

    private final ServidorHttpFalso servidor = new ServidorHttpFalso();
    private final NominatimClient client = new NominatimClient(servidor.url(), Duration.ofSeconds(2),
            "Fretai-teste/1.0", Duration.ZERO);

    @AfterEach
    void parar() {
        servidor.close();
    }

    @Test
    @DisplayName("Acha o endereço completo e identifica a aplicação no User-Agent")
    void enderecoCompleto() {
        servidor.responder(200, """
                [{"lat":"-23.5498381","lon":"-46.6341081","place_rank":30,"type":"house"}]
                """);

        Optional<Coordenadas> ponto = client.localizar(SE, "100");

        assertEquals(new Coordenadas(-23.5498381, -46.6341081), ponto.orElseThrow());
        assertEquals("Fretai-teste/1.0", servidor.ultimoUserAgent());
        String query = servidor.requisicoes().getFirst().getQuery();
        assertTrue(query.contains("street=100 Praça da Sé"), query);
        assertTrue(query.contains("countrycodes=br"), query);
    }

    @Test
    @DisplayName("Rua desconhecida no OSM → tenta de novo só com cidade e UF")
    void caiParaCidade() {
        // O servidor falso responde sempre igual: vazio nas duas tentativas.
        servidor.responder(200, "[]");

        assertTrue(client.localizar(SE, "100").isEmpty());
        assertEquals(2, servidor.requisicoes().size());
        assertFalse(servidor.requisicoes().getLast().getQuery().contains("street="));
    }

    @Test
    @DisplayName("O OSM conhece a rua, mas não o número → o ponto é um trecho qualquer dela")
    void soARua() {
        servidor.responder(200, """
                [{"lat":"-22.9135185","lon":"-47.0553852","place_rank":26,"type":"primary"}]
                """);

        assertEquals(PrecisaoDoPonto.RUA, client.localizar(SE, "1200").orElseThrow().precisao());
    }

    @Test
    @DisplayName("Sem número no pedido, nem o ponto mais exato da rua é o endereço")
    void semNumero() {
        servidor.responder(200, """
                [{"lat":"-22.9135185","lon":"-47.0553852","place_rank":30,"type":"bank"}]
                """);

        assertEquals(PrecisaoDoPonto.RUA, client.localizar(SE, null).orElseThrow().precisao());
    }

    @Test
    @DisplayName("Rodovia sem o quilômetro achado pode estar a dezenas de km: vale como cidade")
    void rodovia() {
        servidor.responder(200, """
                [{"lat":"-23.1","lon":"-46.9","place_rank":26,"type":"motorway"}]
                """);

        assertEquals(PrecisaoDoPonto.CIDADE, client.localizar(SE, "100").orElseThrow().precisao());
    }

    @Test
    @DisplayName("Endereço sem rua no CEP → o ponto é o centro da cidade")
    void soACidade() {
        servidor.responder(200, """
                [{"lat":"-22.9056391","lon":"-47.059564","place_rank":16,"type":"administrative"}]
                """);

        Coordenadas ponto = client.localizar(new Endereco("13000-000", null, null, "Campinas", "SP"), "80").orElseThrow();

        assertEquals(PrecisaoDoPonto.CIDADE, ponto.precisao());
    }

    @Test
    @DisplayName("Serviço fora do ar → vazio, sem exceção")
    void servicoFora() {
        servidor.responder(503, "");

        assertTrue(client.localizar(SE, "100").isEmpty());
    }
}

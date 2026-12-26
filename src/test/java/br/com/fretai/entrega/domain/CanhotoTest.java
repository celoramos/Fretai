package br.com.fretai.entrega.domain;

import br.com.fretai.endereco.domain.Coordenadas;
import br.com.fretai.endereco.domain.PrecisaoDoPonto;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.support.Fixtures;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Canhoto: a distância até o endereço de entrega")
class CanhotoTest {

    private static final double RAIO_KM = 0.5;
    private static final Coordenadas CENTRO = new Coordenadas(-22.9035, -43.1757);
    private static final Coordenadas A_TRES_KM = new Coordenadas(-22.9305, -43.1757);
    private static final Coordenadas SAO_PAULO = new Coordenadas(-23.5505, -46.6333);

    @Test
    @DisplayName("O mapa achou o número: vale a até 500 m, e a distância fica gravada")
    void numeroExato() {
        RegraNegocioException longe = assertThrows(RegraNegocioException.class,
                () -> canhoto(PrecisaoDoPonto.NUMERO, A_TRES_KM));
        // "3.002 km" se lê três mil e dois em português.
        assertEquals("Você está a 3 km do destino. O canhoto só vale a até 0,5 km do endereço de entrega.", longe.getMessage());

        Canhoto canhoto = canhoto(PrecisaoDoPonto.NUMERO, CENTRO);
        assertTrue(canhoto.localConferido());
        assertEquals(0, canhoto.getDistanciaDestinoKm().signum());
    }

    @Test
    @DisplayName("O mapa só achou a rua ou a cidade: o motorista no portão certo não é recusado")
    void enderecoAproximado() {
        for (PrecisaoDoPonto precisao : new PrecisaoDoPonto[] {PrecisaoDoPonto.RUA, PrecisaoDoPonto.CIDADE}) {
            Canhoto canhoto = canhoto(precisao, A_TRES_KM);

            // Três quilômetros medidos de um ponto aproximado não provam nada: quem contratou não vê número nenhum.
            assertFalse(canhoto.localConferido(), precisao.name());
            assertNull(canhoto.getDistanciaDestinoKm(), precisao.name());
        }
    }

    @Test
    @DisplayName("Nem com o endereço aproximado o canhoto vale de outro estado")
    void outroEstado() {
        for (PrecisaoDoPonto precisao : PrecisaoDoPonto.values()) {
            assertThrows(RegraNegocioException.class, () -> canhoto(precisao, SAO_PAULO), precisao.name());
        }
    }

    private static Canhoto canhoto(PrecisaoDoPonto precisao, Coordenadas ondeEstava) {
        Frete frete = Fixtures.freteComEntregaEm(new Coordenadas(CENTRO.latitude(), CENTRO.longitude(), precisao));
        return new Canhoto(frete, UUID.randomUUID(), "foto", "assinatura", "Bruno", ondeEstava, RAIO_KM,
                Instant.now().plusSeconds(60), "hash");
    }
}

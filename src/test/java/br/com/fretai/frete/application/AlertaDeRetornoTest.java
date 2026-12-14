package br.com.fretai.frete.application;

import br.com.fretai.endereco.domain.Coordenadas;
import br.com.fretai.frete.domain.EventosFrete;
import br.com.fretai.frete.domain.FiltroBusca;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("Alerta de frete de volta antes de descarregar")
class AlertaDeRetornoTest {

    private static final ZoneId SP = ZoneId.of("America/Sao_Paulo");
    private static final Instant AGORA = Instant.parse("2026-12-14T11:00:00Z");

    private final FreteRepository fretes = mock(FreteRepository.class);
    private final BuscaFreteService busca = mock(BuscaFreteService.class);
    private final ApplicationEventPublisher eventos = mock(ApplicationEventPublisher.class);
    private final AlertaDeRetorno alerta = new AlertaDeRetorno(fretes, busca, eventos, 2, Clock.fixed(AGORA, SP));
    private final FiltroBusca filtro = new FiltroBusca(new Coordenadas(-12.97, -38.5), 150, null, 0,
            null, null, null, null, null, null);

    @Test
    @DisplayName("Com frete de volta: marca o frete e avisa uma vez, olhando a entrega de hoje a dois dias")
    void avisaQuemTemRetorno() {
        Frete ida = mock(Frete.class);
        UUID id = UUID.randomUUID();
        when(ida.getId()).thenReturn(id);
        when(fretes.descarregandoSemAvisoDeRetorno(LocalDate.of(2026, 12, 14), LocalDate.of(2026, 12, 16)))
                .thenReturn(List.of(ida));
        when(busca.filtroDeRetorno(ida)).thenReturn(Optional.of(filtro));
        when(busca.buscar(any(FiltroBusca.class), any())).thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 1), 3));

        assertEquals(1, alerta.avisar());

        verify(ida).registrarAvisoDeRetorno(AGORA);
        verify(eventos).publishEvent(new EventosFrete.RetornoDisponivel(id, 3));
    }

    @Test
    @DisplayName("Sem frete de volta, ou sem coordenada no destino: não marca, e a próxima rodada tenta de novo")
    void semRetornoNaoMarca() {
        Frete semNada = mock(Frete.class);
        Frete semCoordenada = mock(Frete.class);
        when(fretes.descarregandoSemAvisoDeRetorno(any(), any())).thenReturn(List.of(semNada, semCoordenada));
        when(busca.filtroDeRetorno(semNada)).thenReturn(Optional.of(filtro));
        when(busca.filtroDeRetorno(semCoordenada)).thenReturn(Optional.empty());
        when(busca.buscar(any(FiltroBusca.class), any())).thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 1), 0));

        assertEquals(0, alerta.avisar());

        verify(semNada, never()).registrarAvisoDeRetorno(any());
        verify(semCoordenada, never()).registrarAvisoDeRetorno(any());
        verify(eventos, never()).publishEvent(any(Object.class));
    }
}

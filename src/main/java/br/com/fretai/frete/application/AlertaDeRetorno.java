package br.com.fretai.frete.application;

import br.com.fretai.frete.domain.EventosFrete;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Retorno inteligente: até dois dias antes de descarregar, avisa o motorista de que há frete de volta saindo
 * perto do destino, que ele ainda tem tempo de fechar. O aviso do aceite olha só o que existia naquela hora;
 * este pega o que foi publicado depois. Sem frete de volta, não avisa e tenta de novo na próxima rodada.
 */
@Service
public class AlertaDeRetorno {

    private final FreteRepository freteRepository;
    private final BuscaFreteService buscaFreteService;
    private final ApplicationEventPublisher eventos;
    private final int diasAntes;
    private final Clock relogio;

    @Autowired
    public AlertaDeRetorno(FreteRepository freteRepository, BuscaFreteService buscaFreteService,
                           ApplicationEventPublisher eventos, @Value("${fretai.retorno.alerta-dias-antes:2}") int diasAntes) {
        this(freteRepository, buscaFreteService, eventos, diasAntes, Clock.system(ZoneId.of("America/Sao_Paulo")));
    }

    AlertaDeRetorno(FreteRepository freteRepository, BuscaFreteService buscaFreteService,
                    ApplicationEventPublisher eventos, int diasAntes, Clock relogio) {
        this.freteRepository = freteRepository;
        this.buscaFreteService = buscaFreteService;
        this.eventos = eventos;
        this.diasAntes = diasAntes;
        this.relogio = relogio;
    }

    /** @return quantos motoristas foram avisados */
    @Transactional
    public int avisar() {
        LocalDate hoje = LocalDate.now(relogio);
        int avisados = 0;
        for (Frete ida : freteRepository.descarregandoSemAvisoDeRetorno(hoje, hoje.plusDays(diasAntes))) {
            long quantos = buscaFreteService.filtroDeRetorno(ida)
                    .map(f -> buscaFreteService.buscar(f, PageRequest.of(0, 1)).getTotalElements())
                    .orElse(0L);
            if (quantos > 0) {
                ida.registrarAvisoDeRetorno(relogio.instant());
                eventos.publishEvent(new EventosFrete.RetornoDisponivel(ida.getId(), quantos));
                avisados++;
            }
        }
        return avisados;
    }
}

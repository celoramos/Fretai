package br.com.fretai.frete.infra;

import br.com.fretai.frete.application.AlertaDeRetorno;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Três vezes por dia procura frete de volta para quem está perto de descarregar. */
@Component
class AlertaDeRetornoJob {

    private static final Logger log = LoggerFactory.getLogger(AlertaDeRetornoJob.class);

    private final AlertaDeRetorno alerta;

    AlertaDeRetornoJob(AlertaDeRetorno alerta) {
        this.alerta = alerta;
    }

    @Scheduled(cron = "${fretai.retorno.alerta-cron}", zone = "America/Sao_Paulo")
    void executar() {
        try {
            int avisados = alerta.avisar();
            if (avisados > 0) {
                log.info("{} motoristas avisados de frete de volta.", avisados);
            }
        } catch (RuntimeException e) {
            log.error("Falha ao procurar frete de volta; nova tentativa na próxima rodada.", e);
        }
    }
}

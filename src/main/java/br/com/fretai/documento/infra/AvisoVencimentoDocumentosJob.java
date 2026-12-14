package br.com.fretai.documento.infra;

import br.com.fretai.documento.application.AvisoVencimentoDocumentos;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Todo dia de manhã, avisa quem tem documento perto de vencer. */
@Component
class AvisoVencimentoDocumentosJob {

    private static final Logger log = LoggerFactory.getLogger(AvisoVencimentoDocumentosJob.class);

    private final AvisoVencimentoDocumentos aviso;

    AvisoVencimentoDocumentosJob(AvisoVencimentoDocumentos aviso) {
        this.aviso = aviso;
    }

    @Scheduled(cron = "${fretai.documentos.aviso-vencimento-cron}", zone = "America/Sao_Paulo")
    void executar() {
        try {
            int avisados = aviso.avisar();
            if (avisados > 0) {
                log.info("{} motoristas avisados de documento perto de vencer.", avisados);
            }
        } catch (RuntimeException e) {
            log.error("Falha ao avisar documentos perto de vencer; nova tentativa amanhã.", e);
        }
    }
}

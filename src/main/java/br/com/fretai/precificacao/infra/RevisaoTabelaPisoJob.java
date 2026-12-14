package br.com.fretai.precificacao.infra;

import br.com.fretai.precificacao.application.RevisaoTabelaPiso;
import br.com.fretai.precificacao.domain.SituacaoTabelaPiso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Todo dia confere se a tabela de piso ainda vale e, se não, deixa um WARN no log: é o gancho para o
 * alerta do monitoramento. A tabela nova não entra sozinha: a ANTT publica em PDF no DOU, e alguém
 * confere os números antes de eles virarem preço.
 */
@Component
class RevisaoTabelaPisoJob {

    private static final Logger log = LoggerFactory.getLogger(RevisaoTabelaPisoJob.class);

    private final RevisaoTabelaPiso revisao;

    RevisaoTabelaPisoJob(RevisaoTabelaPiso revisao) {
        this.revisao = revisao;
    }

    @Scheduled(cron = "${fretai.preco.revisao-tabela-cron}", zone = "America/Sao_Paulo")
    void executar() {
        try {
            avisar(revisao.situacao());
        } catch (RuntimeException e) {
            log.error("Não foi possível conferir a validade da tabela de piso ANTT.", e);
        }
    }

    static void avisar(SituacaoTabelaPiso s) {
        if (s.revisaoVencida()) {
            log.warn("Tabela de piso ANTT possivelmente vencida: {} vale desde {} e a revisão semestral era até {}. "
                    + "Confira a norma nova no site da ANTT e atualize os coeficientes.",
                    s.norma(), s.vigenteDesde(), s.proximaRevisao());
        }
        if (s.gatilhoDiesel()) {
            log.warn("Diesel variou {} desde a tabela de piso ({} → {} em {}): a ANTT deve publicar tabela nova.",
                    s.variacaoDiesel(), s.dieselReferencia(), s.dieselObservado(), s.dieselObservadoEm());
        }
    }
}

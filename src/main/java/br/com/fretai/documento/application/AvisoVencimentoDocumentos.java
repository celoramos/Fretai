package br.com.fretai.documento.application;

import br.com.fretai.documento.domain.Documento;
import br.com.fretai.documento.domain.DocumentoRepository;
import br.com.fretai.documento.domain.EventosDocumento;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Avisa uma vez cada motorista cujo documento verificado vence nos próximos dias, para ele renovar antes
 * de ficar sem poder negociar. Quem já mandou um novo do mesmo tipo, em dia, não é avisado.
 */
@Service
public class AvisoVencimentoDocumentos {

    private final DocumentoRepository documentoRepository;
    private final ApplicationEventPublisher eventos;
    private final int diasDeAntecedencia;
    private final Clock relogio = Clock.system(ZoneId.of("America/Sao_Paulo"));

    public AvisoVencimentoDocumentos(DocumentoRepository documentoRepository, ApplicationEventPublisher eventos,
                                     @Value("${fretai.documentos.aviso-vencimento-dias}") int diasDeAntecedencia) {
        this.documentoRepository = documentoRepository;
        this.eventos = eventos;
        this.diasDeAntecedencia = diasDeAntecedencia;
    }

    /** @return quantos motoristas foram avisados */
    @Transactional
    public int avisar() {
        LocalDate hoje = LocalDate.now(relogio);
        int avisados = 0;
        for (Documento d : documentoRepository.vencendoSemAviso(hoje, hoje.plusDays(diasDeAntecedencia))) {
            d.registrarAvisoDeVencimento();
            boolean jaRenovou = documentoRepository.existsByMotoristaIdAndTipoAndVerificadoTrueAndValidoAteAfter(
                    d.getMotorista().getId(), d.getTipo(), d.getValidoAte());
            if (!jaRenovou) {
                eventos.publishEvent(new EventosDocumento.DocumentoVencendo(d.getId(), d.getMotorista().getId(),
                        d.getTipo(), d.getValidoAte()));
                avisados++;
            }
        }
        return avisados;
    }
}

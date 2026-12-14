package br.com.fretai.documento.application.dto;

import br.com.fretai.documento.domain.Documento;
import br.com.fretai.documento.domain.TipoDocumento;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;

/**
 * Metadados só. O arquivo se obtém por {@code POST /api/documentos/{id}/link}, que registra o acesso.
 *
 * @param freteId      nulo para documento do cofre do motorista (vale para todos os fretes)
 * @param motivoRecusa o que o administrador escreveu ao recusar; nulo enquanto não foi recusado
 * @param validoAte    validade conferida pelo administrador; nula antes da verificação e no comprovante
 * @param vencido      verificado e com a validade já passada
 */
public record DocumentoResponse(UUID id, UUID motoristaId, UUID freteId, TipoDocumento tipo, String contentType,
                                long tamanhoBytes, boolean verificado, Instant verificadoEm, Instant recusadoEm,
                                String motivoRecusa, Instant criadoEm, LocalDate validoAte, boolean vencido) {

    private static final ZoneId BRASIL = ZoneId.of("America/Sao_Paulo");

    public static DocumentoResponse de(Documento d) {
        return new DocumentoResponse(d.getId(), d.getMotorista().getId(),
                d.getFrete() == null ? null : d.getFrete().getId(), d.getTipo(),
                d.getContentType(), d.getTamanhoBytes(), d.isVerificado(), d.getVerificadoEm(), d.getRecusadoEm(),
                d.getMotivoRecusa(), d.getCriadoEm(), d.getValidoAte(), d.vencidoEm(LocalDate.now(BRASIL)));
    }
}

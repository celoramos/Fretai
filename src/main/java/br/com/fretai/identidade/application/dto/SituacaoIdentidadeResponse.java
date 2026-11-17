package br.com.fretai.identidade.application.dto;

import br.com.fretai.identidade.domain.VerificacaoIdentidade;
import java.time.Instant;

/**
 * Em que pé está o cadastro facial do motorista. Sem notas nem imagens: isso é só para o administrador.
 *
 * @param status NENHUMA, APROVADA, EM_REVISAO ou RECUSADA
 */
public record SituacaoIdentidadeResponse(String status, String motivoRecusa, Instant enviadaEm, Instant decididaEm) {

    public static final SituacaoIdentidadeResponse NENHUMA = new SituacaoIdentidadeResponse("NENHUMA", null, null, null);

    public static SituacaoIdentidadeResponse de(VerificacaoIdentidade v) {
        return new SituacaoIdentidadeResponse(v.getStatus().name(), v.getMotivoRecusa(), v.getCriadoEm(),
                v.getDecididoEm());
    }
}

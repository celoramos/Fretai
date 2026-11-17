package br.com.fretai.identidade.application;

import br.com.fretai.identidade.domain.StatusIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import br.com.fretai.reputacao.domain.RostoConferido;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Responde ao perfil público desde quando o rosto do motorista está conferido: na hora ou pela revisão. */
@Component
class RostoConferidoDoMotorista implements RostoConferido {

    private final VerificacaoIdentidadeRepository verificacoes;

    RostoConferidoDoMotorista(VerificacaoIdentidadeRepository verificacoes) {
        this.verificacoes = verificacoes;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Instant> desde(UUID motoristaId) {
        return verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(motoristaId)
                .filter(v -> v.getStatus() == StatusIdentidade.APROVADA)
                .map(v -> v.getDecididoEm() != null ? v.getDecididoEm() : v.getCriadoEm());
    }
}

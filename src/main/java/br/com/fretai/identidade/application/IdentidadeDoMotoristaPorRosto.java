package br.com.fretai.identidade.application;

import br.com.fretai.frete.domain.IdentidadeDoMotorista;
import br.com.fretai.identidade.domain.StatusIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Responde ao frete se o motorista pode negociar: o cadastro facial mais recente dele está aprovado.
 * Com {@code fretai.rosto.exigir-identidade=false} (só nos testes antigos), todo motorista pode.
 */
@Component
class IdentidadeDoMotoristaPorRosto implements IdentidadeDoMotorista {

    private final VerificacaoIdentidadeRepository verificacoes;
    private final boolean exigir;

    IdentidadeDoMotoristaPorRosto(VerificacaoIdentidadeRepository verificacoes,
                                  @Value("${fretai.rosto.exigir-identidade}") boolean exigir) {
        this.verificacoes = verificacoes;
        this.exigir = exigir;
    }

    @Override
    @Transactional(readOnly = true)
    public boolean podeNegociar(UUID motoristaId) {
        return !exigir || verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(motoristaId)
                .map(v -> v.getStatus() == StatusIdentidade.APROVADA)
                .orElse(false);
    }
}

package br.com.fretai.identidade.application;

import br.com.fretai.frete.domain.IdentidadeDoMotorista;
import br.com.fretai.identidade.domain.ConferenciaSaidaRepository;
import br.com.fretai.identidade.domain.StatusIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import java.time.Duration;
import java.time.Instant;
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
    private final ConferenciaSaidaRepository conferencias;
    private final boolean exigir;
    private final Duration validadeConferencia;

    IdentidadeDoMotoristaPorRosto(VerificacaoIdentidadeRepository verificacoes, ConferenciaSaidaRepository conferencias,
                                  @Value("${fretai.rosto.exigir-identidade}") boolean exigir,
                                  @Value("${fretai.rosto.validade-conferencia}") Duration validadeConferencia) {
        this.verificacoes = verificacoes;
        this.conferencias = conferencias;
        this.exigir = exigir;
        this.validadeConferencia = validadeConferencia;
    }

    @Override
    @Transactional(readOnly = true)
    public boolean podeNegociar(UUID motoristaId) {
        return !exigir || verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(motoristaId)
                .map(v -> v.getStatus() == StatusIdentidade.APROVADA)
                .orElse(false);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean saidaConferida(UUID freteId, UUID motoristaId) {
        return conferencias.existsByFreteIdAndMotoristaIdAndAprovadaTrueAndCriadoEmAfter(freteId, motoristaId,
                Instant.now().minus(validadeConferencia));
    }

    @Override
    @Transactional(readOnly = true)
    public boolean saidaNaoConferida(UUID freteId) {
        return conferencias.existsByFreteIdAndAprovadaFalse(freteId);
    }
}

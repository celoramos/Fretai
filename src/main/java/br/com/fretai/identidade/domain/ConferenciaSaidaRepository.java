package br.com.fretai.identidade.domain;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConferenciaSaidaRepository extends JpaRepository<ConferenciaSaida, UUID> {

    /** Tentativas dentro da janela: depois do limite, só o contratante libera. */
    long countByFreteIdAndMotoristaIdAndCriadoEmAfter(UUID freteId, UUID motoristaId, Instant desde);

    /** Selfie aprovada ainda válida para o "iniciar viagem". */
    boolean existsByFreteIdAndMotoristaIdAndAprovadaTrueAndCriadoEmAfter(UUID freteId, UUID motoristaId, Instant desde);

    boolean existsByFreteIdAndAprovadaTrue(UUID freteId);

    boolean existsByFreteIdAndAprovadaFalse(UUID freteId);
}

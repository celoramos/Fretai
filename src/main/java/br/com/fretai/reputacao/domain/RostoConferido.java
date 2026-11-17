package br.com.fretai.reputacao.domain;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Desde quando o rosto do motorista está conferido. Respondido pelo módulo de identidade. */
public interface RostoConferido {

    /** @return vazio quando o cadastro facial mais recente não está aprovado */
    Optional<Instant> desde(UUID motoristaId);
}

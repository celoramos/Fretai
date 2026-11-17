package br.com.fretai.identidade.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VerificacaoIdentidadeRepository extends JpaRepository<VerificacaoIdentidade, UUID> {

    /** Vale sempre o cadastro facial mais recente do motorista. */
    Optional<VerificacaoIdentidade> findFirstByMotoristaIdOrderByCriadoEmDesc(UUID motoristaId);

    List<VerificacaoIdentidade> findByStatusOrderByCriadoEm(StatusIdentidade status);

    List<VerificacaoIdentidade> findByMotoristaId(UUID motoristaId);
}

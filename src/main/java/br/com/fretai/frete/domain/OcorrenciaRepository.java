package br.com.fretai.frete.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface OcorrenciaRepository extends JpaRepository<Ocorrencia, UUID> {

    boolean existsByFreteIdAndResolvidaEmIsNull(UUID freteId);

    List<Ocorrencia> findByFreteIdOrderByAbertaEmDesc(UUID freteId);

    /** A fila do suporte, da mais antiga para a mais nova. */
    @Query("SELECT o FROM Ocorrencia o JOIN FETCH o.frete WHERE o.resolvidaEm IS NULL ORDER BY o.abertaEm")
    List<Ocorrencia> abertas();
}

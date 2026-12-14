package br.com.fretai.pagamento.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ComprovanteRendaRepository extends JpaRepository<ComprovanteRenda, UUID> {

    @EntityGraph(attributePaths = "motorista")
    Optional<ComprovanteRenda> findByCodigo(String codigo);
}

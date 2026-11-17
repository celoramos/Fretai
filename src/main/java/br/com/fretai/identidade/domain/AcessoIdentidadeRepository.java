package br.com.fretai.identidade.domain;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AcessoIdentidadeRepository extends JpaRepository<AcessoIdentidade, UUID> {
}

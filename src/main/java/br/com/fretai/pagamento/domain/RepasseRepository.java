package br.com.fretai.pagamento.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

/** Quem muda um repasse trava antes o pagamento dele ({@link PagamentoRepository#travar}). */
public interface RepasseRepository extends JpaRepository<Repasse, UUID> {

    Optional<Repasse> findByPagamentoIdAndParcela(UUID pagamentoId, Parcela parcela);

    boolean existsByPagamentoIdAndParcelaAndStatus(UUID pagamentoId, Parcela parcela, StatusRepasse status);

    boolean existsByPagamentoIdAndStatus(UUID pagamentoId, StatusRepasse status);
}

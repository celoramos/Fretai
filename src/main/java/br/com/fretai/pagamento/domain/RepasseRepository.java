package br.com.fretai.pagamento.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Quem muda um repasse trava antes o pagamento dele ({@link PagamentoRepository#travar}). */
public interface RepasseRepository extends JpaRepository<Repasse, UUID> {

    Optional<Repasse> findFirstByPagamentoIdAndParcelaOrderByTentativaDesc(UUID pagamentoId, Parcela parcela);

    /**
     * O repasse de uma transferência do PSP. Pela referência só enquanto ele não tem o id de lá: é o caso da resposta
     * que se perdeu.
     */
    @Query("""
            SELECT r FROM Repasse r
            WHERE r.transferenciaId = :transferenciaId OR (r.id = :referencia AND r.transferenciaId IS NULL)""")
    Optional<Repasse> daTransferencia(String transferenciaId, UUID referencia);

    /** De quem é essa transferência, sem carregar o repasse: ele só pode ser lido depois de travar o pagamento. */
    @Query("""
            SELECT r.pagamento.id FROM Repasse r
            WHERE r.transferenciaId = :transferenciaId OR (r.id = :referencia AND r.transferenciaId IS NULL)""")
    Optional<UUID> pagamentoDaTransferencia(String transferenciaId, UUID referencia);

    boolean existsByPagamentoIdAndParcelaAndStatus(UUID pagamentoId, Parcela parcela, StatusRepasse status);

    boolean existsByPagamentoIdAndStatus(UUID pagamentoId, StatusRepasse status);
}

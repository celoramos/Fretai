package br.com.fretai.pagamento.domain;

import java.util.List;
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

    /** Sem carregar o repasse, pelo mesmo motivo. */
    @Query("SELECT r.pagamento.id FROM Repasse r WHERE r.id = :id")
    Optional<UUID> pagamentoDo(UUID id);

    /** Os Pix que só saem se um administrador mandar ({@link Repasse#esgotouARodada}), do mais antigo ao mais novo. */
    @Query("""
            SELECT r FROM Repasse r JOIN FETCH r.pagamento p JOIN FETCH p.frete JOIN FETCH p.motorista
            WHERE r.status = br.com.fretai.pagamento.domain.StatusRepasse.FALHOU
              AND MOD(r.tentativa, :porRodada) = 0
              AND NOT EXISTS (SELECT 1 FROM Repasse o
                              WHERE o.pagamento = p AND o.parcela = r.parcela AND o.tentativa > r.tentativa)
              AND ((r.parcela = br.com.fretai.pagamento.domain.Parcela.ADIANTAMENTO
                    AND p.status = br.com.fretai.pagamento.domain.StatusPagamento.RETIDO)
                OR (r.parcela = br.com.fretai.pagamento.domain.Parcela.SALDO
                    AND p.status = br.com.fretai.pagamento.domain.StatusPagamento.ADIANTAMENTO_LIBERADO)
                OR (r.parcela = br.com.fretai.pagamento.domain.Parcela.ESTADIA
                    AND p.status = br.com.fretai.pagamento.domain.StatusPagamento.RETIDO)
                OR (r.parcela = br.com.fretai.pagamento.domain.Parcela.DEVOLUCAO
                    AND p.status <> br.com.fretai.pagamento.domain.StatusPagamento.ESTORNADO))
            ORDER BY r.tentadoEm""")
    List<Repasse> parados(int porRodada);

    boolean existsByPagamentoIdAndParcelaAndStatus(UUID pagamentoId, Parcela parcela, StatusRepasse status);

    boolean existsByPagamentoIdAndStatus(UUID pagamentoId, StatusRepasse status);
}

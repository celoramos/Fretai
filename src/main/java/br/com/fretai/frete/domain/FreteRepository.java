package br.com.fretai.frete.domain;

import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface FreteRepository extends JpaRepository<Frete, UUID> {

    /** O frete travado até o fim da transação, para o que só pode acontecer uma vez nele (a cobrança). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT f FROM Frete f WHERE f.id = :id")
    Optional<Frete> travar(UUID id);

    // Carrega as partes na mesma query: evita o problema N+1 ao listar.
    @EntityGraph(attributePaths = {"cliente", "empresa", "motorista", "veiculo"})
    Page<Frete> findByStatus(StatusFrete status, Pageable pageable);

    @EntityGraph(attributePaths = {"empresa", "motorista", "veiculo"})
    Page<Frete> findByEmpresaId(UUID empresaId, Pageable pageable);

    @EntityGraph(attributePaths = {"cliente", "motorista", "veiculo"})
    Page<Frete> findByClienteId(UUID clienteId, Pageable pageable);

    long countByEmpresaId(UUID empresaId);

    long countByEmpresaIdAndStatusIn(UUID empresaId, Collection<StatusFrete> status);

    long countByMotoristaIdAndStatusIn(UUID motoristaId, Collection<StatusFrete> status);

    /**
     * Base do alerta de "fretão": quanto se paga por km em fretes parecidos
     * (mesmas UFs, distância próxima, recentes, não cancelados).
     */
    @Query("""
            SELECT new br.com.fretai.frete.domain.MediaPrecoRota(AVG(f.valorTotal / f.distanciaKm), COUNT(f))
            FROM Frete f
            WHERE f.pontoColeta.uf = :ufOrigem AND f.pontoEntrega.uf = :ufDestino
              AND f.valorTotal IS NOT NULL AND f.distanciaKm BETWEEN :kmMinimo AND :kmMaximo AND f.distanciaKm > 0
              AND f.criadoEm >= :desde AND f.status <> br.com.fretai.frete.domain.StatusFrete.CANCELADO
              AND f.id <> :ignorar""")
    MediaPrecoRota mediaDaRota(String ufOrigem, String ufDestino, BigDecimal kmMinimo, BigDecimal kmMaximo,
                               Instant desde, UUID ignorar);

    /** Quem pergunta é o contratante (cliente ou empresa) de um frete deste motorista num destes status. */
    @Query("""
            SELECT COUNT(f) > 0 FROM Frete f LEFT JOIN f.cliente c LEFT JOIN f.empresa e
            WHERE f.motorista.id = :motoristaId AND f.status IN :status
              AND (c.id = :usuarioId OR e.id = :empresaId)""")
    boolean contratanteFechouCom(UUID motoristaId, UUID usuarioId, UUID empresaId, Collection<StatusFrete> status);

    /** Os fretes em que esta pessoa está, de um lado ou do outro, menos os que estão nestes status; o mais antigo antes. */
    @Query("""
            SELECT f FROM Frete f LEFT JOIN f.cliente c LEFT JOIN f.empresa e LEFT JOIN f.motorista m
            WHERE (c.id = :usuarioId OR m.id = :usuarioId OR e.id = :empresaId) AND f.status NOT IN :fora
            ORDER BY f.criadoEm""")
    List<Frete> deQuemForaDe(UUID usuarioId, UUID empresaId, Collection<StatusFrete> fora, Limit limite);

    /** Em trânsito, com a entrega prevista entre as datas, e o motorista ainda não avisado de frete de volta. */
    @Query("""
            SELECT f FROM Frete f
            WHERE f.status = br.com.fretai.frete.domain.StatusFrete.EM_TRANSITO
              AND f.retornoAvisadoEm IS NULL AND f.prazoEntrega BETWEEN :de AND :ate""")
    List<Frete> descarregandoSemAvisoDeRetorno(LocalDate de, LocalDate ate);

    /** Os fretes publicados no período, só com o que a conta de liquidez usa. */
    @Query("""
            SELECT f.criadoEm AS criadoEm, f.aceitoEm AS aceitoEm, f.status AS status,
                   f.pontoColeta.cidade AS cidade, f.pontoColeta.uf AS uf
            FROM Frete f WHERE f.criadoEm >= :de AND f.criadoEm < :ate""")
    List<FreteParaLiquidez> paraLiquidez(Instant de, Instant ate);

    /**
     * Fretes parados onde não deviam: abertos sem fechar, aceitos sem sair, em trânsito com o prazo vencido e
     * entregues sem o saldo cair. Os limites vêm de quem chama.
     */
    @Query("""
            SELECT f FROM Frete f
            WHERE (f.status IN :abertos AND f.criadoEm < :abertoAntesDe)
               OR (f.status = :aceito AND f.aceitoEm < :aceitoAntesDe)
               OR (f.status = :emTransito AND f.prazoEntrega < :hoje)
               OR (f.status = :entregue AND f.concluidoEm < :entregueAntesDe)
            ORDER BY f.criadoEm""")
    List<Frete> travados(Collection<StatusFrete> abertos, Instant abertoAntesDe, StatusFrete aceito,
                         Instant aceitoAntesDe, StatusFrete emTransito, LocalDate hoje, StatusFrete entregue,
                         Instant entregueAntesDe, Pageable pagina);
}

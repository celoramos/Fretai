package br.com.fretai.pagamento.domain;

import br.com.fretai.frete.domain.Frete;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface PagamentoRepository extends JpaRepository<Pagamento, UUID> {

    /** A cobrança que vale para o frete: a última que não foi estornada. */
    Optional<Pagamento> findFirstByFreteIdAndFinalidadeAndStatusNotOrderByCriadoEmDesc(
            UUID freteId, Finalidade finalidade, StatusPagamento status);

    /** A última que chegou a ser paga e está nesta situação. */
    Optional<Pagamento> findFirstByFreteIdAndFinalidadeAndStatusAndPagoEmIsNotNullOrderByCriadoEmDesc(
            UUID freteId, Finalidade finalidade, StatusPagamento status);

    /**
     * O mesmo, travado até o fim da transação. Para quem vai mandar dinheiro: o {@code @Version} só acusa o
     * choque ao gravar, depois que a segunda transferência já saiu do PSP.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Pagamento> findFirstTravadoByFreteIdAndFinalidadeAndStatusNotOrderByCriadoEmDesc(
            UUID freteId, Finalidade finalidade, StatusPagamento status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Pagamento p WHERE p.id = :id")
    Optional<Pagamento> travar(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Pagamento p WHERE p.cobrancaId = :cobrancaId")
    Optional<Pagamento> travarPelaCobranca(String cobrancaId);

    /** Cobranças com adiantamento, saldo ou estadia transferidos ao motorista no período [de, ate). */
    @Query("""
            select p from Pagamento p join fetch p.frete
            where p.motorista.id = :motoristaId
              and ((p.adiantamentoLiberadoEm >= :de and p.adiantamentoLiberadoEm < :ate)
                or (p.saldoLiberadoEm >= :de and p.saldoLiberadoEm < :ate))
            """)
    List<Pagamento> recebidosNoPeriodo(UUID motoristaId, Instant de, Instant ate);

    /** Algum pagamento veio de outro PSP, ou do ambiente de teste deste? */
    boolean existsByGatewayNot(String gateway);

    boolean existsByFreteIdAndFinalidadeAndStatusNot(UUID freteId, Finalidade finalidade, StatusPagamento status);

    boolean existsByFreteIdAndFinalidadeAndStatus(UUID freteId, Finalidade finalidade, StatusPagamento status);

    /** Saldos com janela de contestação vencida e sem bloqueio: o job libera. */
    @Query("""
            SELECT p FROM Pagamento p
            WHERE p.status = br.com.fretai.pagamento.domain.StatusPagamento.ADIANTAMENTO_LIBERADO
              AND p.saldoBloqueado = false AND p.saldoLiberavelApos IS NOT NULL AND p.saldoLiberavelApos <= :agora""")
    List<Pagamento> saldosLiberaveis(Instant agora);

    /** Carga já saiu, mas o adiantamento não foi (PSP fora do ar na hora): o job tenta de novo. */
    @Query("""
            SELECT p FROM Pagamento p
            WHERE p.finalidade = br.com.fretai.pagamento.domain.Finalidade.FRETE
              AND p.status = br.com.fretai.pagamento.domain.StatusPagamento.RETIDO
              AND p.frete.status IN (br.com.fretai.frete.domain.StatusFrete.EM_TRANSITO,
                                     br.com.fretai.frete.domain.StatusFrete.ENTREGUE)""")
    List<Pagamento> adiantamentosAtrasados();

    /** Estadia paga que ainda não foi para o motorista (PSP fora do ar na hora): o job tenta de novo. */
    @Query("""
            SELECT p FROM Pagamento p
            WHERE p.finalidade = br.com.fretai.pagamento.domain.Finalidade.ESTADIA
              AND p.status = br.com.fretai.pagamento.domain.StatusPagamento.RETIDO""")
    List<Pagamento> estadiasAtrasadas();

    /** Fretes deste contratante com o tempo parado por pagar, do mais antigo ao mais novo. */
    @Query("""
            SELECT f FROM Frete f
            WHERE (f.empresa.id = :contratanteId OR f.cliente.id = :contratanteId) AND f.estadia.aPagar > 0
              AND NOT EXISTS (
                  SELECT p.id FROM Pagamento p
                  WHERE p.frete = f AND p.finalidade = br.com.fretai.pagamento.domain.Finalidade.ESTADIA
                    AND p.status IN (br.com.fretai.pagamento.domain.StatusPagamento.RETIDO,
                                     br.com.fretai.pagamento.domain.StatusPagamento.LIBERADO))
            ORDER BY f.concluidoEm""")
    List<Frete> comEstadiaPorPagar(UUID contratanteId, Limit limite);

    /** Pago e ainda não transferido inteiro ao motorista. O do frete cancelado não conta: esse volta a quem pagou. */
    @Query("""
            SELECT COUNT(p) > 0 FROM Pagamento p JOIN p.frete f
            WHERE p.motorista.id = :motoristaId
              AND p.status IN (br.com.fretai.pagamento.domain.StatusPagamento.RETIDO,
                               br.com.fretai.pagamento.domain.StatusPagamento.ADIANTAMENTO_LIBERADO)
              AND (p.finalidade = br.com.fretai.pagamento.domain.Finalidade.ESTADIA
                OR f.status <> br.com.fretai.frete.domain.StatusFrete.CANCELADO)""")
    boolean aCaminhoDoMotorista(UUID motoristaId);

    /** Pago por este contratante e por devolver: o Pix do frete cancelado, ou a parte de uma contestação procedente. */
    @Query("""
            SELECT COUNT(p) > 0 FROM Pagamento p JOIN p.frete f
            WHERE (p.contratanteEmpresa.id = :contratanteId OR p.contratanteCliente.id = :contratanteId)
              AND p.pagoEm IS NOT NULL AND p.status <> br.com.fretai.pagamento.domain.StatusPagamento.ESTORNADO
              AND ((p.finalidade = br.com.fretai.pagamento.domain.Finalidade.FRETE
                    AND f.status = br.com.fretai.frete.domain.StatusFrete.CANCELADO)
                OR (p.valorDevolucao > 0 AND p.devolvidoEm IS NULL))""")
    boolean voltandoAoContratante(UUID contratanteId);

    /**
     * Frete cancelado, mas a cobrança dele segue aberta ou paga (PSP fora do ar na hora): o job tenta o estorno de
     * novo. A estadia não entra: ela é devida justamente porque o frete foi cancelado.
     */
    @Query("""
            SELECT p FROM Pagamento p
            WHERE p.finalidade = br.com.fretai.pagamento.domain.Finalidade.FRETE
              AND p.status IN (br.com.fretai.pagamento.domain.StatusPagamento.PENDENTE,
                               br.com.fretai.pagamento.domain.StatusPagamento.RETIDO)
              AND p.frete.status = br.com.fretai.frete.domain.StatusFrete.CANCELADO""")
    List<Pagamento> estornosAtrasados();

    /** Contestação procedente, e a parte de quem pagou ainda não voltou. Sem o Pix pago, não há o que devolver. */
    @Query("""
            SELECT p FROM Pagamento p
            WHERE p.valorDevolucao > 0 AND p.devolvidoEm IS NULL AND p.pagoEm IS NOT NULL
              AND p.status <> br.com.fretai.pagamento.domain.StatusPagamento.ESTORNADO""")
    List<Pagamento> devolucoesAtrasadas();

    /** Base do "% em dia": cobranças de frete da empresa que já venceram (pagas ou não), menos as canceladas. */
    @Query("""
            SELECT p FROM Pagamento p
            WHERE p.finalidade = br.com.fretai.pagamento.domain.Finalidade.FRETE
              AND p.contratanteEmpresa.id = :empresaId AND p.vencimento < :agora
              AND (p.status <> br.com.fretai.pagamento.domain.StatusPagamento.ESTORNADO OR p.pagoEm IS NOT NULL)""")
    List<Pagamento> vencidosDaEmpresa(UUID empresaId, Instant agora);
}

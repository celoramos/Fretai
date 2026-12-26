package br.com.fretai.pagamento.application;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.pagamento.application.dto.CobrancaEstadiaResponse;
import br.com.fretai.pagamento.domain.Finalidade;
import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.Pagamento;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import br.com.fretai.pagamento.domain.Parcela;
import br.com.fretai.pagamento.domain.StatusPagamento;
import br.com.fretai.shared.exception.AcessoNegadoException;
import br.com.fretai.shared.exception.ConflitoException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * O Pix da estadia. O valor só existe depois da entrega, quando o do frete já foi cobrado, então é outra cobrança, com
 * a vida dela: quem contratou paga, e o PSP manda o valor inteiro ao motorista. Não segura o saldo do frete, nem é
 * segurada por uma contestação da entrega.
 */
@Service
public class CobrancaDaEstadia {

    private static final Logger log = LoggerFactory.getLogger(CobrancaDaEstadia.class);
    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

    private final PagamentoRepository pagamentoRepository;
    private final FreteRepository freteRepository;
    private final GatewayPagamento gateway;
    private final RepasseDoPagamento repasse;
    private final Duration prazoCobranca;
    private final TransactionTemplate transacao;

    public CobrancaDaEstadia(PagamentoRepository pagamentoRepository, FreteRepository freteRepository,
                             GatewayPagamento gateway, RepasseDoPagamento repasse,
                             @Value("${fretai.pagamento.prazo-cobranca}") Duration prazoCobranca,
                             PlatformTransactionManager transacoes) {
        this.pagamentoRepository = pagamentoRepository;
        this.freteRepository = freteRepository;
        this.gateway = gateway;
        this.repasse = repasse;
        this.prazoCobranca = prazoCobranca;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /**
     * Sem transação em volta da chamada ao PSP. Dois cliques juntos podem criar duas cobranças lá: só uma é gravada
     * aqui, com o frete travado, e a outra é cancelada antes de alguém ver o código dela.
     */
    public CobrancaEstadiaResponse gerar(UUID freteId, UsuarioLogado quem) {
        Instant vencimento = Instant.now().plus(prazoCobranca);
        GatewayPagamento.NovaCobranca pedido = transacao.execute(status -> preparar(freteId, quem, vencimento));
        GatewayPagamento.CobrancaPix cobranca = gateway.criarCobrancaPix(pedido);
        try {
            return transacao.execute(status -> gravar(freteId, pedido.valor(), vencimento, cobranca));
        } catch (RuntimeException e) {
            cancelar(cobranca.id(), freteId);
            throw e;
        }
    }

    private GatewayPagamento.NovaCobranca preparar(UUID freteId, UsuarioLogado quem, Instant vencimento) {
        Frete frete = freteRepository.findById(freteId).orElseThrow(CobrancaDaEstadia::freteNaoEncontrado);
        if (!quem.isAdmin() && !frete.ehContratante(quem)) {
            throw new AcessoNegadoException("Só quem contratou o frete gera a cobrança da estadia.");
        }
        BigDecimal valor = frete.estadiaAPagar();
        if (valor.signum() == 0) {
            throw new RegraNegocioException("Este frete não tem estadia a pagar.");
        }
        exigirSemCobranca(freteId);
        if (frete.getMotorista().getChavePix() == null) {
            throw new RegraNegocioException("O motorista ainda não cadastrou a chave Pix para receber.");
        }
        Pagador pagador = Pagador.de(frete);
        return new GatewayPagamento.NovaCobranca("estadia-" + freteId, valor, LocalDate.ofInstant(vencimento, BRASILIA),
                "Estadia do frete Fretaí " + freteId, pagador.nome(), pagador.documento(), pagador.email());
    }

    private CobrancaEstadiaResponse gravar(UUID freteId, BigDecimal valor, Instant vencimento,
                                           GatewayPagamento.CobrancaPix cobranca) {
        Frete frete = freteRepository.travar(freteId).orElseThrow(CobrancaDaEstadia::freteNaoEncontrado);
        exigirSemCobranca(freteId);
        return CobrancaEstadiaResponse.de(pagamentoRepository.save(
                Pagamento.daEstadia(frete, valor, vencimento, gateway.nome(), cobranca)));
    }

    /** Se nem o cancelamento passar, a cobrança fica no PSP sem ninguém ter o código dela: vence sozinha. */
    private void cancelar(String cobrancaId, UUID freteId) {
        try {
            gateway.estornar(cobrancaId);
        } catch (RuntimeException e) {
            log.error("A cobrança {} da estadia do frete {} sobrou no PSP e não foi cancelada.", cobrancaId, freteId, e);
        }
    }

    @Transactional(readOnly = true)
    public CobrancaEstadiaResponse buscar(UUID freteId, UsuarioLogado quem) {
        Frete frete = freteRepository.findById(freteId).orElseThrow(CobrancaDaEstadia::freteNaoEncontrado);
        if (!quem.isAdmin() && !frete.ehContratante(quem) && !frete.ehMotoristaDoFrete(quem)) {
            throw new AcessoNegadoException("Só quem participa do frete vê o pagamento da estadia.");
        }
        return vigente(freteId).map(CobrancaEstadiaResponse::de)
                .orElseThrow(() -> new RecursoNaoEncontradoException("A estadia deste frete ainda não tem cobrança."));
    }

    /** O Pix de quem contratou caiu: o valor vai para o motorista. Sem transação aqui: ver {@link RepasseDoPagamento}. */
    public void repassar(UUID pagamentoId) {
        repasse.repassar(pagamentoId, Parcela.ESTADIA);
    }

    @Transactional(readOnly = true)
    public List<UUID> repassesPendentes() {
        return pagamentoRepository.estadiasAtrasadas().stream().map(Pagamento::getId).toList();
    }

    private void exigirSemCobranca(UUID freteId) {
        if (vigente(freteId).isPresent()) {
            throw new ConflitoException("A estadia deste frete já tem uma cobrança.");
        }
    }

    private Optional<Pagamento> vigente(UUID freteId) {
        return pagamentoRepository.findFirstByFreteIdAndFinalidadeAndStatusNotOrderByCriadoEmDesc(freteId,
                Finalidade.ESTADIA, StatusPagamento.ESTORNADO);
    }

    private static RecursoNaoEncontradoException freteNaoEncontrado() {
        return new RecursoNaoEncontradoException("Frete não encontrado.");
    }
}

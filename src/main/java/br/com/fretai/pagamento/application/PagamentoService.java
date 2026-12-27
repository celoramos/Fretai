package br.com.fretai.pagamento.application;

import br.com.fretai.frete.domain.Autor;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.pagamento.application.dto.PagamentoResponse;
import br.com.fretai.pagamento.application.dto.ReenvioResponse;
import br.com.fretai.pagamento.application.dto.RepasseParadoResponse;
import br.com.fretai.pagamento.domain.EventosPagamento;
import br.com.fretai.pagamento.domain.Finalidade;
import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.Pagamento;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import br.com.fretai.pagamento.domain.Parcela;
import br.com.fretai.pagamento.domain.Repasse;
import br.com.fretai.pagamento.domain.RepasseRepository;
import br.com.fretai.pagamento.domain.StatusPagamento;
import br.com.fretai.pagamento.domain.StatusRepasse;
import br.com.fretai.pagamento.domain.WebhookRecebido;
import br.com.fretai.pagamento.domain.WebhookRecebidoRepository;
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
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Orquestra o PSP ao longo do frete. O dinheiro nunca passa pelo Fretaí:
 * <ol>
 *   <li>no aceite, o contratante gera a cobrança Pix;</li>
 *   <li>o webhook do PSP confirma o pagamento → RETIDO;</li>
 *   <li>a carga sai → o PSP transfere o adiantamento ao motorista;</li>
 *   <li>o canhoto chega e a janela de contestação passa → o PSP transfere o saldo; o frete vira PAGO.</li>
 * </ol>
 * Cancelado antes da saída, a cobrança é cancelada ou o valor devolvido. Entrega contestada segura o saldo até um
 * administrador decidir; se a contestação procede, ele divide o saldo entre o motorista e quem contratou.
 * A estadia é outra cobrança: ver {@link CobrancaDaEstadia}.
 */
@Service
public class PagamentoService {

    private static final Logger log = LoggerFactory.getLogger(PagamentoService.class);
    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

    private final PagamentoRepository pagamentoRepository;
    private final WebhookRecebidoRepository webhookRepository;
    private final FreteRepository freteRepository;
    private final GatewayPagamento gateway;
    private final ApplicationEventPublisher eventos;
    private final Duration prazoCobranca;
    private final RepasseRepository repasseRepository;
    private final RepasseDoPagamento repasse;

    public PagamentoService(PagamentoRepository pagamentoRepository, WebhookRecebidoRepository webhookRepository,
                            FreteRepository freteRepository, GatewayPagamento gateway,
                            ApplicationEventPublisher eventos,
                            @Value("${fretai.pagamento.prazo-cobranca}") Duration prazoCobranca,
                            RepasseRepository repasseRepository, RepasseDoPagamento repasse) {
        this.pagamentoRepository = pagamentoRepository;
        this.webhookRepository = webhookRepository;
        this.freteRepository = freteRepository;
        this.gateway = gateway;
        this.eventos = eventos;
        this.prazoCobranca = prazoCobranca;
        this.repasseRepository = repasseRepository;
        this.repasse = repasse;
    }

    /** Com o frete travado: o segundo clique espera o primeiro e encontra a cobrança, em vez de criar outra no PSP. */
    @Transactional
    public PagamentoResponse gerarCobranca(UUID freteId, UsuarioLogado quem) {
        Frete frete = freteRepository.travar(freteId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Frete não encontrado."));
        if (!quem.isAdmin() && !frete.ehContratante(quem)) {
            throw new AcessoNegadoException("Só quem contratou o frete gera a cobrança.");
        }
        if (frete.getStatus() != StatusFrete.ACEITO) {
            throw new IllegalStateException("A cobrança é gerada depois do aceite e antes da saída da carga.");
        }
        if (vigente(freteId).isPresent()) {
            throw new ConflitoException("Este frete já tem uma cobrança.");
        }
        if (frete.getMotorista().getChavePix() == null) {
            throw new RegraNegocioException("O motorista ainda não cadastrou a chave Pix para receber.");
        }
        BigDecimal valor = Objects.requireNonNull(frete.getValorAcordado(), "Frete aceito sem valor acordado.");
        Pagador pagador = Pagador.de(frete);
        Instant vencimento = Instant.now().plus(prazoCobranca);

        GatewayPagamento.CobrancaPix cobranca = gateway.criarCobrancaPix(new GatewayPagamento.NovaCobranca(
                freteId.toString(), valor.add(frete.taxaSobre(valor)), LocalDate.ofInstant(vencimento, BRASILIA),
                "Frete Fretaí " + freteId, pagador.nome(), pagador.documento(), pagador.email()));
        Pagamento pagamento = new Pagamento(frete, valor,
                Objects.requireNonNullElse(frete.getAdiantamentoPercentual(), BigDecimal.ZERO), vencimento,
                gateway.nome(), cobranca);
        return PagamentoResponse.de(pagamentoRepository.save(pagamento));
    }

    @Transactional(readOnly = true)
    public PagamentoResponse buscar(UUID freteId, UsuarioLogado quem) {
        Frete frete = carregarFrete(freteId);
        if (!quem.isAdmin() && !frete.ehContratante(quem) && !frete.ehMotoristaDoFrete(quem)) {
            throw new AcessoNegadoException("Só quem participa do frete vê o pagamento.");
        }
        return vigente(freteId).or(() -> devolvido(frete)).map(PagamentoResponse::de)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Este frete ainda não tem cobrança."));
    }

    /**
     * Webhook do PSP. Idempotente: o id do evento é gravado antes de qualquer
     * efeito, e um reenvio é reconhecido e ignorado.
     */
    @Transactional
    public void processarWebhook(String corpo, Map<String, String> cabecalhos) {
        Optional<GatewayPagamento.NotificacaoPagamento> lida = gateway.lerWebhook(corpo, cabecalhos);
        if (lida.isEmpty()) {
            return;
        }
        GatewayPagamento.NotificacaoPagamento notificacao = lida.get();
        if (webhookRepository.existsById(notificacao.idEvento())) {
            log.info("Webhook {} repetido; ignorado.", notificacao.idEvento());
            return;
        }
        // saveAndFlush: dois reenvios simultâneos esbarram na chave primária aqui, antes de qualquer efeito.
        webhookRepository.saveAndFlush(new WebhookRecebido(gateway.nome(), notificacao));

        notificacao.transferencias().forEach(repasse::receberAviso);
        if (notificacao.tipo() != GatewayPagamento.TipoNotificacao.PAGAMENTO_CONFIRMADO
                && notificacao.tipo() != GatewayPagamento.TipoNotificacao.PAGAMENTO_ESTORNADO) {
            return;
        }
        Optional<Pagamento> encontrado = pagamentoRepository.travarPelaCobranca(notificacao.cobrancaId());
        if (encontrado.isEmpty()) {
            log.warn("Webhook {} de cobrança desconhecida {}", notificacao.idEvento(), notificacao.cobrancaId());
            return;
        }
        Pagamento pagamento = encontrado.get();
        if (notificacao.tipo() == GatewayPagamento.TipoNotificacao.PAGAMENTO_CONFIRMADO) {
            if (pagamento.getStatus() == StatusPagamento.PENDENTE) {
                if (!pagamento.cobertoPor(notificacao.valor())) {
                    log.error("A cobrança {} do frete {} foi paga com {} em vez de {} e não vale como paga: conferir à mão.",
                            pagamento.getCobrancaId(), pagamento.getFrete().getId(), notificacao.valor(),
                            pagamento.getValorCobrado());
                    return;
                }
                pagamento.confirmarRecebimento(Instant.now());
                if (pagamento.getFinalidade() == Finalidade.ESTADIA) {
                    eventos.publishEvent(new EventosPagamento.EstadiaRecebida(pagamento.getId()));
                } else if (pagamento.getFrete().getStatus() == StatusFrete.CANCELADO) {
                    // A cobrança não pôde ser cancelada no PSP e foi paga depois: ninguém é avisado para
                    // carregar, e o job devolve o valor.
                    log.warn("Pix do frete cancelado {} recebido; o valor será devolvido.", pagamento.getFrete().getId());
                } else {
                    eventos.publishEvent(new EventosPagamento.PagamentoRetido(pagamento.getFrete().getId(),
                            pagamento.getValorTotal()));
                }
            } else if (pagamento.getStatus() == StatusPagamento.ESTORNADO && pagamento.getPagoEm() == null) {
                // Pagou depois de cancelado: devolve. Com pagoEm, é aviso atrasado de um valor já devolvido.
                gateway.estornar(pagamento.getCobrancaId());
            }
        } else if (!pagamento.devolveTudo()) {
            // Se a decisão foi devolver tudo, este aviso é da nossa devolução, e o frete segue para o fim.
            registrarEstornoDoPsp(pagamento);
        }
    }

    /** Se já está ESTORNADO, é o aviso do estorno que nós mesmos pedimos. */
    private void registrarEstornoDoPsp(Pagamento pagamento) {
        StatusPagamento antes = pagamento.getStatus();
        if (antes == StatusPagamento.ESTORNADO) {
            return;
        }
        pagamento.registrarEstornoDoPsp();
        if (antes == StatusPagamento.ADIANTAMENTO_LIBERADO || antes == StatusPagamento.LIBERADO
                || repasseRepository.existsByPagamentoIdAndStatus(pagamento.getId(), StatusRepasse.EM_ENVIO)) {
            log.error("O PSP devolveu ao pagador a cobrança do frete {}, que já tinha dinheiro com o motorista ou a caminho ({}): conferir à mão.",
                    pagamento.getFrete().getId(), antes);
        } else {
            log.warn("O PSP devolveu ao pagador a cobrança do frete {} ({}).", pagamento.getFrete().getId(), antes);
        }
    }

    /** A carga saiu: o adiantamento vai para o motorista. Sem transação aqui: ver {@link RepasseDoPagamento}. */
    public void liberarAdiantamentoDoFrete(UUID freteId) {
        vigente(freteId).ifPresent(p -> repasse.repassar(p.getId(), Parcela.ADIANTAMENTO));
    }

    /** Cancelado antes da saída: cancela a cobrança (ou devolve, se já foi paga). */
    @Transactional
    public void estornarDoFrete(UUID freteId) {
        vigenteTravado(freteId).ifPresent(this::estornar);
    }

    /**
     * Só chama o PSP se ainda há o que desfazer: depois que o adiantamento saiu, pedir o estorno
     * devolveria ao pagador um dinheiro que já está com o motorista.
     */
    private void estornar(Pagamento pagamento) {
        if (pagamento.getStatus() != StatusPagamento.PENDENTE && pagamento.getStatus() != StatusPagamento.RETIDO) {
            return;
        }
        gateway.estornar(pagamento.getCobrancaId());
        pagamento.estornar();
    }

    /**
     * O canhoto chegou: o saldo sai em {@code aPartirDe}, se ninguém contestar até lá. A data é gravada mesmo
     * com o Pix ainda não pago ou com o adiantamento atrasado: quando isso se resolve, o job segue daqui.
     */
    @Transactional
    public void agendarSaldo(UUID freteId, Instant aPartirDe) {
        vigenteTravado(freteId)
                .filter(p -> p.getStatus() != StatusPagamento.LIBERADO)
                .ifPresent(p -> p.agendarLiberacaoSaldo(aPartirDe));
    }

    @Transactional
    public void bloquearSaldo(UUID freteId) {
        vigenteTravado(freteId).ifPresent(pagamento -> {
            if (repasseRepository.existsByPagamentoIdAndParcelaAndStatus(pagamento.getId(), Parcela.SALDO,
                    StatusRepasse.EM_ENVIO)) {
                throw new RegraNegocioException("O saldo já está sendo transferido; a contestação chegou tarde.");
            }
            pagamento.bloquearSaldo();
        });
    }

    /** Contestação decidida a favor do motorista: o saldo inteiro volta a poder sair. */
    @Transactional
    public void desbloquearSaldo(UUID freteId) {
        vigenteTravado(freteId).ifPresent(pagamento -> {
            pagamento.desbloquearSaldo();
            avisarDecisao(pagamento);
        });
    }

    /**
     * Contestação procedente: uma parte do saldo vai para o motorista e o resto volta para quem pagou. Aqui só fica
     * decidido; o dinheiro sai na próxima rodada do job. Frete sem cobrança não tem o que dividir.
     */
    @Transactional
    public void dividirSaldo(UUID freteId, BigDecimal parteDoMotorista, Autor quem) {
        vigenteTravado(freteId).ifPresent(pagamento -> {
            pagamento.dividirSaldo(parteDoMotorista, quem);
            avisarDecisao(pagamento);
        });
    }

    private void avisarDecisao(Pagamento pagamento) {
        eventos.publishEvent(new EventosPagamento.SaldoDecidido(pagamento.getFrete().getId(),
                pagamento.getValorSaldo(), pagamento.valorDa(Parcela.DEVOLUCAO)));
    }

    /**
     * Libera um saldo pronto: transfere, marca LIBERADO e fecha o frete como PAGO.
     *
     * @return false se ainda não era hora (bloqueado, janela aberta ou outro processo já enviando)
     */
    public boolean liberarSaldo(UUID pagamentoId) {
        return repasse.repassar(pagamentoId, Parcela.SALDO);
    }

    /** A parte de quem contratou, depois de uma contestação procedente. */
    public void devolverAoContratante(UUID pagamentoId) {
        repasse.repassar(pagamentoId, Parcela.DEVOLUCAO);
    }

    @Transactional(readOnly = true)
    public List<UUID> devolucoesPendentes() {
        return pagamentoRepository.devolucoesAtrasadas().stream().map(Pagamento::getId).toList();
    }

    /** A fila do administrador: os Pix que não chegaram e não saem mais sozinhos. */
    @Transactional(readOnly = true)
    public List<RepasseParadoResponse> repassesParados() {
        return repasseRepository.parados(Repasse.TENTATIVAS_POR_RODADA).stream().map(RepasseParadoResponse::de).toList();
    }

    /** Sem transação aqui: ver {@link RepasseDoPagamento}. */
    public ReenvioResponse reenviarRepasse(UUID repasseId, UsuarioLogado quem) {
        return ReenvioResponse.de(repasse.reenviar(repasseId, Autor.de(quem)));
    }

    @Transactional(readOnly = true)
    public List<UUID> adiantamentosPendentes() {
        return pagamentoRepository.adiantamentosAtrasados().stream().map(Pagamento::getId).toList();
    }

    public void retentarAdiantamento(UUID pagamentoId) {
        repasse.repassar(pagamentoId, Parcela.ADIANTAMENTO);
    }

    /** Fretes cancelados com o PSP fora do ar: o valor continua preso até o estorno passar. */
    @Transactional(readOnly = true)
    public List<UUID> estornosPendentes() {
        return pagamentoRepository.estornosAtrasados().stream().map(Pagamento::getId).toList();
    }

    @Transactional
    public void retentarEstorno(UUID pagamentoId) {
        pagamentoRepository.travar(pagamentoId)
                .filter(p -> p.getFrete().getStatus() == StatusFrete.CANCELADO)
                .ifPresent(this::estornar);
    }

    @Transactional(readOnly = true)
    public List<UUID> saldosProntos() {
        return pagamentoRepository.saldosLiberaveis(Instant.now()).stream().map(Pagamento::getId).toList();
    }

    private Optional<Pagamento> vigente(UUID freteId) {
        return pagamentoRepository.findFirstByFreteIdAndFinalidadeAndStatusNotOrderByCriadoEmDesc(freteId,
                Finalidade.FRETE, StatusPagamento.ESTORNADO);
    }

    /**
     * Frete cancelado depois de pago: quem pagou vê que o dinheiro voltou. Só no cancelado, porque num frete
     * aceito o estorno vindo do PSP não pode esconder que falta gerar outra cobrança.
     */
    private Optional<Pagamento> devolvido(Frete frete) {
        if (frete.getStatus() != StatusFrete.CANCELADO) {
            return Optional.empty();
        }
        return pagamentoRepository.findFirstByFreteIdAndFinalidadeAndStatusAndPagoEmIsNotNullOrderByCriadoEmDesc(
                frete.getId(), Finalidade.FRETE, StatusPagamento.ESTORNADO);
    }

    private Optional<Pagamento> vigenteTravado(UUID freteId) {
        return pagamentoRepository.findFirstTravadoByFreteIdAndFinalidadeAndStatusNotOrderByCriadoEmDesc(freteId,
                Finalidade.FRETE, StatusPagamento.ESTORNADO);
    }

    private Frete carregarFrete(UUID freteId) {
        return freteRepository.findById(freteId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Frete não encontrado."));
    }
}

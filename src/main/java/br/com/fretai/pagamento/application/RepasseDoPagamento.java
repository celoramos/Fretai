package br.com.fretai.pagamento.application;

import br.com.fretai.frete.domain.Autor;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.OcorrenciaRepository;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.pagamento.domain.EventosPagamento;
import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.Pagamento;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import br.com.fretai.pagamento.domain.Parcela;
import br.com.fretai.pagamento.domain.Repasse;
import br.com.fretai.pagamento.domain.RepasseRepository;
import br.com.fretai.pagamento.domain.StatusPagamento;
import br.com.fretai.pagamento.domain.StatusRepasse;
import br.com.fretai.pagamento.domain.TransferenciaRecusadaException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Manda a cada um a parte dele, uma vez só: ao motorista o adiantamento, o saldo e a estadia; a quem contratou, o que uma
 * contestação procedente mandou devolver. O perigo é o Pix sair e o Fretaí não ficar sabendo (a resposta se
 * perde, o banco recusa a gravação, a aplicação cai) e mandar outro na rodada seguinte. Por isso são três passos, com
 * o PSP fora de transação:
 * <ol>
 *   <li>grava a intenção, com o id que o PSP vai receber como referência;</li>
 *   <li>transfere; se é uma retomada, antes pergunta ao PSP se aquela referência já saiu;</li>
 *   <li>grava o resultado no repasse, no pagamento e no frete.</li>
 * </ol>
 * Se qualquer passo falha, a intenção fica aberta e a próxima rodada do job retoma do segundo.
 *
 * O PSP aceitar o pedido não é o Pix chegar: isso ele avisa depois, pelo webhook ({@link #receberAviso}).
 */
@Component
class RepasseDoPagamento {

    private static final Logger log = LoggerFactory.getLogger(RepasseDoPagamento.class);

    /**
     * Um envio mais novo que isso pode estar no meio do caminho, noutra thread ou noutra máquina. Fica bem acima do
     * timeout do PSP (10 s para conectar e 10 s para responder).
     */
    private static final Duration ESPERA = Duration.ofMinutes(2);

    private final PagamentoRepository pagamentoRepository;
    private final RepasseRepository repasseRepository;
    private final FreteRepository freteRepository;
    private final OcorrenciaRepository ocorrenciaRepository;
    private final GatewayPagamento gateway;
    private final ApplicationEventPublisher eventos;
    private final TransactionTemplate transacao;

    RepasseDoPagamento(PagamentoRepository pagamentoRepository, RepasseRepository repasseRepository,
                       FreteRepository freteRepository, OcorrenciaRepository ocorrenciaRepository,
                       GatewayPagamento gateway, ApplicationEventPublisher eventos,
                       PlatformTransactionManager transacoes) {
        this.pagamentoRepository = pagamentoRepository;
        this.repasseRepository = repasseRepository;
        this.freteRepository = freteRepository;
        this.ocorrenciaRepository = ocorrenciaRepository;
        this.gateway = gateway;
        this.eventos = eventos;
        this.transacao = new TransactionTemplate(transacoes);
        // Sempre uma nova: cada passo precisa estar no banco antes do seguinte, mesmo chamado de dentro de outra.
        this.transacao.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /**
     * Não chame de dentro de uma transação: o PSP pode levar segundos para responder.
     *
     * @return false se não havia o que mandar agora (ainda não é hora, já foi, ou outro processo está enviando)
     */
    boolean repassar(UUID pagamentoId, Parcela parcela) {
        Envio envio = transacao.execute(status -> preparar(pagamentoId, parcela));
        if (envio.situacao() == Situacao.NADA_A_FAZER) {
            return false;
        }
        if (envio.situacao() == Situacao.CONCLUIDO) {
            return true;
        }
        if (envio.situacao() == Situacao.RETOMADA) {
            Optional<GatewayPagamento.TransferenciaNoPsp> jaSaiu = procurar(envio);
            if (jaSaiu.isPresent()) {
                return transacao.execute(status -> registrar(envio, jaSaiu.get()));
            }
            if (!transacao.execute(status -> confirmarReenvio(envio))) {
                return false;
            }
        }
        GatewayPagamento.TransferenciaNoPsp transferencia = mandar(envio);
        return transacao.execute(status -> registrar(envio, transferencia));
    }

    /**
     * Um administrador mandou sair o Pix que tinha parado; se é do motorista, agora para a chave atual dele. Abre uma rodada nova
     * de tentativas. Se o PSP não responder, o envio fica aberto e o job retoma, sem ninguém precisar clicar de novo.
     *
     * @return como ficou o Pix que saiu daqui
     */
    Repasse reenviar(UUID repasseId, Autor quem) {
        Envio envio = transacao.execute(status -> prepararReenvio(repasseId, quem));
        try {
            GatewayPagamento.TransferenciaNoPsp transferencia = mandar(envio);
            transacao.execute(status -> registrar(envio, transferencia));
        } catch (ServicoExternoIndisponivelException e) {
            log.warn("O PSP não respondeu ao reenvio do Pix {}; o job retoma.", envio.repasseId(), e);
        }
        return repasseRepository.findById(envio.repasseId()).orElseThrow();
    }

    private Envio prepararReenvio(UUID repasseId, Autor quem) {
        UUID pagamentoId = repasseRepository.pagamentoDo(repasseId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Repasse não encontrado."));
        Pagamento pagamento = travar(pagamentoId);
        Repasse parado = repasseRepository.findById(repasseId).orElseThrow();
        Parcela parcela = parado.getParcela();
        boolean ehOUltimo = repasseRepository.findFirstByPagamentoIdAndParcelaOrderByTentativaDesc(pagamentoId, parcela)
                .filter(ultimo -> ultimo.getId().equals(repasseId)).isPresent();
        if (!ehOUltimo || !parado.esgotouARodada() || !pagamento.aguarda(parcela)) {
            throw new IllegalStateException("Este Pix não está mais parado. Atualize a fila.");
        }
        if (!podeSair(pagamento, parcela)) {
            throw new RegraNegocioException(
                    "O saldo está guardado por uma contestação ou ocorrência. Resolva antes de reenviar.");
        }
        if (parcela == Parcela.DEVOLUCAO) {
            pagamento.getFrete().anotar(quem, "Devolução para quem contratou reenviada pelo suporte.");
        } else {
            boolean chaveNova = pagamento.usarChaveAtualDoMotorista();
            pagamento.getFrete().anotar(quem, (parcela == Parcela.ESTADIA ? "Pix da " : "Pix do ")
                    + parcela.name().toLowerCase(Locale.ROOT)
                    + " reenviado pelo suporte" + (chaveNova ? ", para a chave Pix nova do motorista." : "."));
        }
        return Envio.de(repasseRepository.save(
                new Repasse(pagamento, parcela, parado.getTentativa() + 1, Instant.now())), Situacao.NOVO);
    }

    private Optional<GatewayPagamento.TransferenciaNoPsp> procurar(Envio envio) {
        return envio.devolucao() != null
                ? gateway.buscarDevolucao(envio.devolucao().cobrancaId(), envio.devolucao().referencia())
                : gateway.buscarTransferencia(envio.pix().referencia(), envio.criadoEm());
    }

    /** Recusado na hora é uma falha como a que o PSP avisa depois: conta como tentativa e guarda o motivo. */
    private GatewayPagamento.TransferenciaNoPsp mandar(Envio envio) {
        String referencia = envio.repasseId().toString();
        try {
            if (envio.devolucao() != null) {
                gateway.devolver(envio.devolucao());
                return new GatewayPagamento.TransferenciaNoPsp(null, referencia, false, null);
            }
            return new GatewayPagamento.TransferenciaNoPsp(gateway.transferirPix(envio.pix()), referencia, false, null);
        } catch (TransferenciaRecusadaException e) {
            return new GatewayPagamento.TransferenciaNoPsp(null, referencia, true, e.getMessage());
        }
    }

    /**
     * O PSP contou o que aconteceu com um Pix. Roda na transação do webhook: se algo falhar aqui, ele avisa de novo.
     */
    void receberAviso(GatewayPagamento.TransferenciaNoPsp transferencia) {
        UUID referencia = comoUuid(transferencia.referencia());
        Optional<UUID> pagamentoId = repasseRepository.pagamentoDaTransferencia(transferencia.id(), referencia);
        if (pagamentoId.isEmpty()) {
            log.warn("Aviso de uma transferência que não é de nenhum repasse: {} (referência {})", transferencia.id(),
                    transferencia.referencia());
            return;
        }
        Pagamento pagamento = travar(pagamentoId.get());
        Repasse repasse = repasseRepository.daTransferencia(transferencia.id(), referencia).orElseThrow();
        if (transferencia.falhou()) {
            registrarFalha(pagamento, repasse, transferencia);
            return;
        }
        if (repasse.getStatus() == StatusRepasse.FALHOU) {
            log.error("O PSP disse que o Pix {} chegou, depois de dizer que falhou: conferir à mão.", transferencia.id());
            return;
        }
        if (repasse.getStatus() == StatusRepasse.EM_ENVIO) {
            registrarEnvio(pagamento, repasse, transferencia.id());
        }
        repasse.concluir();
    }

    /** A referência de uma transferência feita no painel do PSP é o que a pessoa tiver escrito, ou nada. */
    private static UUID comoUuid(String referencia) {
        try {
            return referencia == null ? null : UUID.fromString(referencia);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private Envio preparar(UUID pagamentoId, Parcela parcela) {
        Pagamento pagamento = travar(pagamentoId);
        Instant agora = Instant.now();
        Optional<Repasse> anterior =
                repasseRepository.findFirstByPagamentoIdAndParcelaOrderByTentativaDesc(pagamentoId, parcela);
        if (anterior.isPresent() && anterior.get().getStatus() != StatusRepasse.FALHOU) {
            Repasse repasse = anterior.get();
            if (!repasse.abandonadoDesde(agora.minus(ESPERA))) {
                return Envio.sem(Situacao.NADA_A_FAZER);
            }
            // Mesmo que agora não possa mais sair (abriram uma ocorrência), falta saber se já saiu.
            repasse.assumir(agora);
            return Envio.de(repasse, Situacao.RETOMADA);
        }
        if (anterior.filter(Repasse::esgotouARodada).isPresent() || !podeSair(pagamento, parcela)) {
            return Envio.sem(Situacao.NADA_A_FAZER);
        }
        if (pagamento.valorDa(parcela).signum() == 0) {
            concluir(pagamento, parcela, null);
            return Envio.sem(Situacao.CONCLUIDO);
        }
        int tentativa = anterior.map(Repasse::getTentativa).orElse(0) + 1;
        return Envio.de(repasseRepository.save(new Repasse(pagamento, parcela, tentativa, agora)), Situacao.NOVO);
    }

    /**
     * O PSP não conhece a referência, então pode mandar. A consulta pode ter demorado: outro processo pode ter
     * assumido o envio nesse meio-tempo, ou o dinheiro pode ter deixado de poder sair.
     */
    private boolean confirmarReenvio(Envio envio) {
        Pagamento pagamento = travar(envio.pagamentoId());
        Repasse repasse = repasseRepository.findById(envio.repasseId()).orElseThrow();
        if (!repasse.assumidoEm(envio.assumidoEm()) || !podeSair(pagamento, repasse.getParcela())) {
            return false;
        }
        repasse.assumir(Instant.now());
        return true;
    }

    private boolean registrar(Envio envio, GatewayPagamento.TransferenciaNoPsp transferencia) {
        Pagamento pagamento = travar(envio.pagamentoId());
        Repasse repasse = repasseRepository.findById(envio.repasseId()).orElseThrow();
        if (repasse.getStatus() != StatusRepasse.EM_ENVIO) {
            // O aviso do PSP chegou antes, ou outro processo achou a transferência: já está registrado.
            return false;
        }
        if (transferencia.falhou()) {
            registrarFalha(pagamento, repasse, transferencia);
            return false;
        }
        return registrarEnvio(pagamento, repasse, transferencia.id());
    }

    private boolean registrarEnvio(Pagamento pagamento, Repasse repasse, String transferenciaId) {
        repasse.registrarEnvio(transferenciaId);
        if (!pagamento.aguarda(repasse.getParcela())) {
            // O PSP devolveu a cobrança ao pagador com este Pix no caminho. O repasse fica gravado: o dinheiro saiu.
            log.error("O Pix {} ({}) do frete {} saiu com o pagamento já {}: conferir à mão.", transferenciaId,
                    repasse.getParcela(), pagamento.getFrete().getId(), pagamento.getStatus());
            return false;
        }
        concluir(pagamento, repasse.getParcela(), transferenciaId);
        return true;
    }

    /** O Pix não chegou: se ele já contava como pago, volta atrás, e a próxima rodada do job manda outro. */
    private void registrarFalha(Pagamento pagamento, Repasse repasse, GatewayPagamento.TransferenciaNoPsp transferencia) {
        if (repasse.getStatus() == StatusRepasse.FALHOU) {
            return;
        }
        UUID freteId = pagamento.getFrete().getId();
        if (repasse.getStatus() == StatusRepasse.CONCLUIDO) {
            log.error("O PSP disse que o Pix {} do frete {} falhou, depois de dizer que chegou: conferir à mão.",
                    transferencia.id(), freteId);
            return;
        }
        boolean contavaComoPago = repasse.getStatus() == StatusRepasse.ENVIADO;
        repasse.registrarFalha(transferencia.id(), transferencia.motivoFalha());
        if (contavaComoPago) {
            desfazer(pagamento, repasse.getParcela());
        }
        if (!pagamento.aguarda(repasse.getParcela())) {
            log.error("O Pix {} ({}, tentativa {}) do frete {} falhou, e não vai outro (pagamento {}): conferir à mão. Motivo: {}",
                    transferencia.id(), repasse.getParcela(), repasse.getTentativa(), freteId, pagamento.getStatus(),
                    repasse.getMotivoFalha());
        } else if (repasse.esgotouARodada()) {
            log.error("O Pix {} ({}, tentativa {}) do frete {} falhou e ficou parado: reenviar pelo painel. Motivo: {}",
                    transferencia.id(), repasse.getParcela(), repasse.getTentativa(), freteId, repasse.getMotivoFalha());
            eventos.publishEvent(new EventosPagamento.RepasseParado(freteId, repasse.getParcela(), repasse.getValor()));
        } else {
            log.warn("O Pix {} ({}, tentativa {}) do frete {} falhou; o job manda outro. Motivo: {}", transferencia.id(),
                    repasse.getParcela(), repasse.getTentativa(), freteId, repasse.getMotivoFalha());
        }
    }

    private void desfazer(Pagamento pagamento, Parcela parcela) {
        pagamento.desfazerRepasse(parcela);
        Frete frete = pagamento.getFrete();
        if (parcela == Parcela.SALDO && frete.getStatus() == StatusFrete.PAGO) {
            frete.desfazerPagamento(Autor.SISTEMA);
            freteRepository.saveAndFlush(frete);
        }
    }

    private boolean podeSair(Pagamento pagamento, Parcela parcela) {
        UUID freteId = pagamento.getFrete().getId();
        if (parcela == Parcela.SALDO) {
            return pagamento.saldoPodeSair(Instant.now())
                    && !ocorrenciaRepository.existsByFreteIdAndResolvidaEmIsNull(freteId);
        }
        if (parcela == Parcela.ADIANTAMENTO && pagamento.getStatus() == StatusPagamento.PENDENTE) {
            log.warn("Frete {} saiu sem o pagamento confirmado.", freteId);
        }
        return pagamento.aguarda(parcela);
    }

    /** @param transferenciaId nulo quando a parcela é zero (nada a transferir) e na devolução */
    private void concluir(Pagamento pagamento, Parcela parcela, String transferenciaId) {
        Frete frete = pagamento.getFrete();
        if (parcela == Parcela.DEVOLUCAO) {
            pagamento.registrarDevolucao();
            return;
        }
        if (parcela == Parcela.ADIANTAMENTO) {
            pagamento.registrarAdiantamento(transferenciaId);
            eventos.publishEvent(new EventosPagamento.AdiantamentoLiberado(frete.getId(),
                    pagamento.getValorAdiantamento()));
            return;
        }
        if (parcela == Parcela.ESTADIA) {
            pagamento.registrarEstadia(transferenciaId);
            eventos.publishEvent(new EventosPagamento.EstadiaLiberada(frete.getId(), pagamento.getValorTotal()));
            return;
        }
        pagamento.registrarSaldo(transferenciaId);
        frete.registrarPagamento(Autor.SISTEMA);
        freteRepository.saveAndFlush(frete);
        eventos.publishEvent(new EventosPagamento.SaldoLiberado(frete.getId(), pagamento.getValorSaldo()));
    }

    private Pagamento travar(UUID pagamentoId) {
        return pagamentoRepository.travar(pagamentoId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Pagamento não encontrado."));
    }

    private enum Situacao {NADA_A_FAZER, CONCLUIDO, NOVO, RETOMADA}

    /**
     * O que o segundo passo precisa saber, já fora da transação que leu.
     *
     * @param pix       a transferência ao motorista; nulo se é devolução
     * @param devolucao nulo se é Pix ao motorista
     */
    private record Envio(Situacao situacao, UUID pagamentoId, UUID repasseId, Instant criadoEm, Instant assumidoEm,
                         GatewayPagamento.Transferencia pix, GatewayPagamento.Devolucao devolucao) {

        static Envio sem(Situacao situacao) {
            return new Envio(situacao, null, null, null, null, null, null);
        }

        static Envio de(Repasse repasse, Situacao situacao) {
            Pagamento pagamento = repasse.getPagamento();
            String referencia = repasse.getId().toString();
            GatewayPagamento.Transferencia pix = null;
            GatewayPagamento.Devolucao devolucao = null;
            if (repasse.getParcela() == Parcela.DEVOLUCAO) {
                devolucao = new GatewayPagamento.Devolucao(referencia, pagamento.getCobrancaId(), repasse.getValor());
            } else {
                String parte = switch (repasse.getParcela()) {
                    case ADIANTAMENTO -> "Adiantamento";
                    case ESTADIA -> "Estadia";
                    default -> "Saldo";
                };
                pix = new GatewayPagamento.Transferencia(referencia, repasse.getValor(),
                        pagamento.chavePixParaTransferir(), parte + " do frete " + pagamento.getFrete().getId());
            }
            return new Envio(situacao, pagamento.getId(), repasse.getId(), repasse.getCriadoEm(),
                    repasse.getTentadoEm(), pix, devolucao);
        }
    }
}

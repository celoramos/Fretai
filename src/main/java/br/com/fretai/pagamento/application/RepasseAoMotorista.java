package br.com.fretai.pagamento.application;

import br.com.fretai.frete.domain.Autor;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.OcorrenciaRepository;
import br.com.fretai.pagamento.domain.EventosPagamento;
import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.Pagamento;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import br.com.fretai.pagamento.domain.Parcela;
import br.com.fretai.pagamento.domain.Repasse;
import br.com.fretai.pagamento.domain.RepasseRepository;
import br.com.fretai.pagamento.domain.StatusPagamento;
import br.com.fretai.pagamento.domain.StatusRepasse;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import java.time.Duration;
import java.time.Instant;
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
 * Manda ao motorista a parte dele, uma vez só. O perigo é o Pix sair e o Fretaí não ficar sabendo (a resposta se
 * perde, o banco recusa a gravação, a aplicação cai) e mandar outro na rodada seguinte. Por isso são três passos, com
 * o PSP fora de transação:
 * <ol>
 *   <li>grava a intenção, com o id que o PSP vai receber como referência;</li>
 *   <li>transfere; se é uma retomada, antes pergunta ao PSP se aquela referência já saiu;</li>
 *   <li>grava o resultado no repasse, no pagamento e no frete.</li>
 * </ol>
 * Se qualquer passo falha, a intenção fica aberta e a próxima rodada do job retoma do segundo.
 */
@Component
class RepasseAoMotorista {

    private static final Logger log = LoggerFactory.getLogger(RepasseAoMotorista.class);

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

    RepasseAoMotorista(PagamentoRepository pagamentoRepository, RepasseRepository repasseRepository,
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
        Optional<String> jaSaiu = Optional.empty();
        if (envio.situacao() == Situacao.RETOMADA) {
            jaSaiu = gateway.buscarTransferencia(envio.pix().referencia(), envio.criadoEm());
            if (jaSaiu.isEmpty() && !transacao.execute(status -> confirmarReenvio(envio))) {
                return false;
            }
        }
        String transferenciaId = jaSaiu.isPresent() ? jaSaiu.get() : gateway.transferirPix(envio.pix());
        return transacao.execute(status -> registrar(envio, transferenciaId));
    }

    private Envio preparar(UUID pagamentoId, Parcela parcela) {
        Pagamento pagamento = travar(pagamentoId);
        Instant agora = Instant.now();
        Optional<Repasse> anterior = repasseRepository.findByPagamentoIdAndParcela(pagamentoId, parcela);
        if (anterior.isPresent()) {
            Repasse repasse = anterior.get();
            if (!repasse.abandonadoDesde(agora.minus(ESPERA))) {
                return Envio.sem(Situacao.NADA_A_FAZER);
            }
            // Mesmo que agora não possa mais sair (abriram uma ocorrência), falta saber se já saiu.
            repasse.assumir(agora);
            return Envio.de(repasse, Situacao.RETOMADA);
        }
        if (!podeSair(pagamento, parcela)) {
            return Envio.sem(Situacao.NADA_A_FAZER);
        }
        if (pagamento.valorDa(parcela).signum() == 0) {
            concluir(pagamento, parcela, null);
            return Envio.sem(Situacao.CONCLUIDO);
        }
        return Envio.de(repasseRepository.save(new Repasse(pagamento, parcela, agora)), Situacao.NOVO);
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

    private boolean registrar(Envio envio, String transferenciaId) {
        Pagamento pagamento = travar(envio.pagamentoId());
        Repasse repasse = repasseRepository.findById(envio.repasseId()).orElseThrow();
        if (repasse.getStatus() != StatusRepasse.EM_ENVIO) {
            return false;
        }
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

    private boolean podeSair(Pagamento pagamento, Parcela parcela) {
        UUID freteId = pagamento.getFrete().getId();
        if (parcela == Parcela.SALDO) {
            return pagamento.saldoPodeSair(Instant.now())
                    && !ocorrenciaRepository.existsByFreteIdAndResolvidaEmIsNull(freteId);
        }
        if (pagamento.getStatus() == StatusPagamento.PENDENTE) {
            log.warn("Frete {} saiu sem o pagamento confirmado.", freteId);
        }
        return pagamento.aguarda(Parcela.ADIANTAMENTO);
    }

    /** @param transferenciaId nulo quando a parcela é zero (nada a transferir) */
    private void concluir(Pagamento pagamento, Parcela parcela, String transferenciaId) {
        Frete frete = pagamento.getFrete();
        if (parcela == Parcela.ADIANTAMENTO) {
            pagamento.registrarAdiantamento(transferenciaId);
            eventos.publishEvent(new EventosPagamento.AdiantamentoLiberado(frete.getId(),
                    pagamento.getValorAdiantamento()));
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

    /** O que o segundo passo precisa saber, já fora da transação que leu. */
    private record Envio(Situacao situacao, UUID pagamentoId, UUID repasseId, Instant criadoEm, Instant assumidoEm,
                         GatewayPagamento.Transferencia pix) {

        static Envio sem(Situacao situacao) {
            return new Envio(situacao, null, null, null, null, null);
        }

        static Envio de(Repasse repasse, Situacao situacao) {
            Pagamento pagamento = repasse.getPagamento();
            String parte = repasse.getParcela() == Parcela.ADIANTAMENTO ? "Adiantamento" : "Saldo";
            return new Envio(situacao, pagamento.getId(), repasse.getId(), repasse.getCriadoEm(),
                    repasse.getTentadoEm(), new GatewayPagamento.Transferencia(repasse.getId().toString(),
                    repasse.getValor(), pagamento.chavePixParaTransferir(),
                    parte + " do frete " + pagamento.getFrete().getId()));
        }
    }
}

package br.com.fretai.pagamento.application;

import br.com.fretai.entrega.domain.Canhoto;
import br.com.fretai.entrega.domain.EventosEntrega;
import br.com.fretai.frete.domain.EventosFrete;
import br.com.fretai.pagamento.domain.EventosPagamento;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * O que acontece com o dinheiro quando o frete anda. Cada reação roda depois
 * do commit de quem a provocou, numa transação nova: a saída, o cancelamento
 * ou o canhoto valem mesmo se a parte do PSP falhar. A transação é programática
 * para que nem um rollback interno escape do try/catch e vire erro para quem
 * já teve sucesso. Adiantamento e estorno que falharam são tentados de novo pelo job.
 *
 * A contestação é a exceção: ver {@link #entregaContestada}.
 */
@Component
class ReacoesAoFrete {

    private static final Logger log = LoggerFactory.getLogger(ReacoesAoFrete.class);

    private final PagamentoService pagamentoService;
    private final CobrancaDaEstadia cobrancaDaEstadia;
    private final TransactionTemplate novaTransacao;

    ReacoesAoFrete(PagamentoService pagamentoService, CobrancaDaEstadia cobrancaDaEstadia,
                   PlatformTransactionManager transacoes) {
        this.pagamentoService = pagamentoService;
        this.cobrancaDaEstadia = cobrancaDaEstadia;
        this.novaTransacao = new TransactionTemplate(transacoes);
        this.novaTransacao.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /** Sem transação em volta: o repasse abre as suas, e a chamada ao PSP fica fora delas. */
    @TransactionalEventListener
    public void transporteIniciado(EventosFrete.TransporteIniciado evento) {
        tentar("liberar o adiantamento", evento.freteId().toString(),
                () -> pagamentoService.liberarAdiantamentoDoFrete(evento.freteId()));
    }

    /** Também sem transação em volta. Se o PSP falhar, o webhook já valeu e o job manda depois. */
    @TransactionalEventListener
    public void estadiaRecebida(EventosPagamento.EstadiaRecebida evento) {
        tentar("mandar a estadia ao motorista", evento.pagamentoId().toString(),
                () -> cobrancaDaEstadia.repassar(evento.pagamentoId()));
    }

    @TransactionalEventListener
    public void freteCancelado(EventosFrete.FreteCancelado evento) {
        executar("estornar o pagamento", evento.freteId().toString(),
                () -> pagamentoService.estornarDoFrete(evento.freteId()));
    }

    @TransactionalEventListener
    public void canhotoRegistrado(EventosEntrega.CanhotoRegistrado evento) {
        executar("agendar o saldo", evento.freteId().toString(),
                () -> pagamentoService.agendarSaldo(evento.freteId(), evento.contestacaoAte()));
    }

    /**
     * Na mesma transação da contestação: ou as duas coisas valem, ou nenhuma. Depois do commit, um bloqueio que
     * falhasse só iria para o log, e o saldo de uma entrega contestada sairia na próxima rodada do job.
     */
    @EventListener
    public void entregaContestada(EventosEntrega.EntregaContestada evento) {
        pagamentoService.bloquearSaldo(evento.freteId());
    }

    /**
     * Também na mesma transação: um valor que não fecha com o saldo recusa a decisão, e uma decisão gravada sem mexer
     * no saldo o deixaria parado para sempre, porque ela não se repete.
     */
    @EventListener
    public void contestacaoResolvida(EventosEntrega.ContestacaoResolvida evento) {
        if (evento.resolucao() == Canhoto.Resolucao.ENTREGA_CONFIRMADA) {
            pagamentoService.desbloquearSaldo(evento.freteId());
        } else {
            pagamentoService.dividirSaldo(evento.freteId(), evento.valorMotorista(), evento.quem());
        }
    }

    private void executar(String acao, String freteId, Runnable passo) {
        tentar(acao, freteId, () -> novaTransacao.executeWithoutResult(status -> passo.run()));
    }

    private static void tentar(String acao, String id, Runnable passo) {
        try {
            passo.run();
        } catch (RuntimeException e) {
            log.error("Não foi possível {} ({}).", acao, id, e);
        }
    }
}

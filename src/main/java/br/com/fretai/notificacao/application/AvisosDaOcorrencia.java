package br.com.fretai.notificacao.application;

import br.com.fretai.frete.domain.EventosFrete;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.Ocorrencia;
import br.com.fretai.frete.domain.OcorrenciaRepository;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
import br.com.fretai.shared.seguranca.Papel;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Ocorrência na estrada: o plantão do suporte (FRETAI_SUPORTE_TELEFONE) e a outra parte do frete sabem na hora;
 * na solução, os dois lados recebem o que o suporte decidiu. Falha no envio não desfaz a ocorrência.
 */
@Component
class AvisosDaOcorrencia {

    private static final Logger log = LoggerFactory.getLogger(AvisosDaOcorrencia.class);

    private final Notificador notificador;
    private final OcorrenciaRepository ocorrenciaRepository;
    private final String telefoneDoSuporte;
    private final TransactionTemplate leitura;

    AvisosDaOcorrencia(Notificador notificador, OcorrenciaRepository ocorrenciaRepository,
                       @Value("${fretai.suporte.telefone:}") String telefoneDoSuporte,
                       PlatformTransactionManager transacoes) {
        this.notificador = notificador;
        this.ocorrenciaRepository = ocorrenciaRepository;
        this.telefoneDoSuporte = telefoneDoSuporte;
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.leitura.setReadOnly(true);
    }

    @TransactionalEventListener
    public void aberta(EventosFrete.OcorrenciaAberta evento) {
        comOcorrencia(evento.ocorrenciaId(), o -> {
            Frete f = o.getFrete();
            String rota = rota(f);
            String tipo = o.getTipo().rotulo();
            enviar(telefoneDoSuporte, TipoNotificacao.OCORRENCIA_ABERTA, "Ocorrência no frete " + rota + ": " + tipo
                    + ". Veja a fila de ocorrências no painel.", rota, tipo);
            boolean abriuOMotorista = o.getPapelDeQuemAbriu() == Papel.MOTORISTA;
            String outraParte = abriuOMotorista ? telefoneDoContratante(f)
                    : f.getMotorista() == null ? null : f.getMotorista().getTelefone();
            enviar(outraParte, TipoNotificacao.OCORRENCIA_ABERTA, "Ocorrência no frete " + rota + ": " + tipo
                    + ". O suporte do Fretaí já foi avisado e o saldo fica guardado até resolver.", rota, tipo);
        });
    }

    @TransactionalEventListener
    public void resolvida(EventosFrete.OcorrenciaResolvida evento) {
        comOcorrencia(evento.ocorrenciaId(), o -> {
            Frete f = o.getFrete();
            String rota = rota(f);
            String texto = "Ocorrência do frete " + rota + " resolvida: " + o.getResolucao();
            if (f.getMotorista() != null) {
                enviar(f.getMotorista().getTelefone(), TipoNotificacao.OCORRENCIA_RESOLVIDA, texto, rota, o.getResolucao());
            }
            enviar(telefoneDoContratante(f), TipoNotificacao.OCORRENCIA_RESOLVIDA, texto, rota, o.getResolucao());
        });
    }

    private void comOcorrencia(UUID id, Consumer<Ocorrencia> acao) {
        try {
            leitura.executeWithoutResult(status -> ocorrenciaRepository.findById(id).ifPresent(acao));
        } catch (RuntimeException e) {
            log.warn("Aviso de ocorrência não enviado: {}", e.getMessage());
        }
    }

    private void enviar(String telefone, TipoNotificacao tipo, String texto, String... parametros) {
        if (telefone == null || telefone.isBlank()) {
            return;
        }
        notificador.enviar(new Notificador.Mensagem(telefone, tipo, texto, List.of(parametros)));
    }

    private static String telefoneDoContratante(Frete f) {
        return f.getEmpresa() != null ? f.getEmpresa().getTelefone() : f.getCliente().getTelefone();
    }

    private static String rota(Frete f) {
        return f.getPontoColeta().getCidade() + "/" + f.getPontoColeta().getUf() + " → "
                + f.getPontoEntrega().getCidade() + "/" + f.getPontoEntrega().getUf();
    }
}

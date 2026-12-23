package br.com.fretai.notificacao.application;

import br.com.fretai.documento.domain.EventosDocumento;
import br.com.fretai.identidade.domain.EventosIdentidade;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
import br.com.fretai.usuario.domain.MotoristaRepository;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Documento recusado ou perto de vencer, e a resposta do cadastro facial: o motorista fica sabendo no WhatsApp,
 * e não só quando abre o app. Como nos avisos do frete, roda depois do commit e falha vira log.
 */
@Component
class AvisosDoDocumento {

    private static final Logger log = LoggerFactory.getLogger(AvisosDoDocumento.class);
    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final Notificador notificador;
    private final MotoristaRepository motoristaRepository;
    private final TransactionTemplate leitura;

    AvisosDoDocumento(Notificador notificador, MotoristaRepository motoristaRepository,
                      PlatformTransactionManager transacoes) {
        this.notificador = notificador;
        this.motoristaRepository = motoristaRepository;
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.leitura.setReadOnly(true);
    }

    @TransactionalEventListener
    public void recusado(EventosDocumento.DocumentoRecusado evento) {
        String documento = evento.tipo().getDescricao();
        avisar(evento.motoristaId(), "documento recusado", TipoNotificacao.DOCUMENTO_RECUSADO,
                "Seu documento (" + documento + ") foi recusado: " + semPonto(evento.motivo())
                        + ". Envie outro pelo app do Fretaí.", documento, evento.motivo());
    }

    @TransactionalEventListener
    public void vencendo(EventosDocumento.DocumentoVencendo evento) {
        String documento = evento.tipo().getDescricao();
        String data = evento.validoAte().format(DATA);
        avisar(evento.motoristaId(), "documento vencendo", TipoNotificacao.DOCUMENTO_VENCENDO,
                "Seu documento (" + documento + ") vence em " + data + ". Envie o novo pelo app do Fretaí: "
                        + "com ele vencido, você não consegue fechar frete.", documento, data);
    }

    @TransactionalEventListener
    public void rostoConferido(EventosIdentidade.CadastroAprovado evento) {
        avisar(evento.motoristaId(), "rosto conferido", TipoNotificacao.ROSTO_CONFERIDO,
                "Seu rosto e sua CNH foram conferidos. Você já pode mandar proposta e fechar frete no Fretaí.");
    }

    @TransactionalEventListener
    public void rostoRecusado(EventosIdentidade.CadastroRecusado evento) {
        avisar(evento.motoristaId(), "rosto recusado", TipoNotificacao.ROSTO_RECUSADO,
                "Seu cadastro facial foi recusado: " + semPonto(evento.motivo()) + ". Envie de novo pelo Perfil, no app do Fretaí.",
                evento.motivo());
    }

    /** Quem recusa escreve com ou sem ponto final. */
    private static String semPonto(String motivo) {
        return motivo.endsWith(".") ? motivo.substring(0, motivo.length() - 1) : motivo;
    }

    private void avisar(UUID motoristaId, String aviso, TipoNotificacao tipo, String texto, String... parametros) {
        try {
            leitura.executeWithoutResult(status -> motoristaRepository.findById(motoristaId)
                    .filter(m -> m.getTelefone() != null && !m.getTelefone().isBlank())
                    .ifPresent(m -> notificador.enviar(new Notificador.Mensagem(m.getTelefone(), tipo, texto,
                            List.of(parametros)))));
        } catch (RuntimeException e) {
            log.warn("Aviso de {} não enviado: {}", aviso, e.getMessage());
        }
    }
}

package br.com.fretai.notificacao.application;

import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
import br.com.fretai.usuario.domain.ChavePixTrocada;
import br.com.fretai.usuario.domain.MotoristaRepository;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Mudança na conta que mexe com dinheiro. Quem troca a chave Pix prova que é o dono, mas a senha pode ter
 * vazado: o aviso vai para o telefone, e não para a tela de quem acabou de trocar.
 */
@Component
class AvisosDaConta {

    private static final Logger log = LoggerFactory.getLogger(AvisosDaConta.class);

    private final Notificador notificador;
    private final MotoristaRepository motoristaRepository;

    AvisosDaConta(Notificador notificador, MotoristaRepository motoristaRepository) {
        this.notificador = notificador;
        this.motoristaRepository = motoristaRepository;
    }

    /** A chave não vai na mensagem: pode ser um CPF ou um e-mail. */
    @TransactionalEventListener
    public void chavePixTrocada(ChavePixTrocada evento) {
        try {
            motoristaRepository.findById(evento.motoristaId())
                    .filter(m -> m.getTelefone() != null && !m.getTelefone().isBlank())
                    .ifPresent(m -> notificador.enviar(new Notificador.Mensagem(m.getTelefone(),
                            TipoNotificacao.CHAVE_PIX_TROCADA, "Seus fretes no Fretaí passaram a cair em uma chave Pix nova. "
                            + "Se não foi você, troque a senha agora e fale com o suporte.", List.of())));
        } catch (RuntimeException e) {
            log.warn("Aviso de chave Pix trocada não enviado: {}", e.getMessage());
        }
    }
}

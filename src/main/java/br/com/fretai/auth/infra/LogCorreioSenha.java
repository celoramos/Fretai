package br.com.fretai.auth.infra;

import br.com.fretai.auth.domain.CorreioSenha;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Para desenvolvimento: sem servidor de e-mail, o link de senha nova sai no log.
 * Quem lê o log troca a senha de qualquer conta que pediu o link, por isso esta classe só existe nos
 * profiles dev e test. Fora deles vale o {@link SmtpCorreioSenha} ({@code fretai.email.habilitado=true}).
 */
@Component
@Profile("dev | test")
@ConditionalOnProperty(name = "fretai.email.habilitado", havingValue = "false", matchIfMissing = true)
class LogCorreioSenha implements CorreioSenha {

    private static final Logger log = LoggerFactory.getLogger(LogCorreioSenha.class);

    @Override
    public void enviarLink(String email, String nome, String link) {
        log.warn("Sem servidor de e-mail: link de senha nova de {} ({}): {}", nome, email, link);
    }

    @Override
    public void enviarConfirmacao(String email, String nome, String link) {
        log.warn("Sem servidor de e-mail: link para confirmar o e-mail de {} ({}): {}", nome, email, link);
    }
}

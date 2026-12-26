package br.com.fretai.auth.application;

import br.com.fretai.auth.domain.CorreioSenha;
import br.com.fretai.auth.domain.FinalidadeToken;
import br.com.fretai.auth.domain.TokenSenha;
import br.com.fretai.auth.domain.TokenSenhaRepository;
import br.com.fretai.shared.exception.ConflitoException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.usuario.domain.ContaCriada;
import br.com.fretai.usuario.domain.Usuario;
import br.com.fretai.usuario.domain.UsuarioRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** O link que prova que o e-mail do cadastro é de quem se cadastrou. O que ele libera está no EmailConfirmado. */
@Service
public class ConfirmacaoDeEmail {

    private static final Duration VALIDADE = Duration.ofDays(2);
    /** Pedidos de outro link por conta, na janela do limitador: ninguém enche a caixa que cadastrou no nome de outro. */
    private static final int MAXIMO_POR_CONTA = 5;
    private static final String LINK_INVALIDO = "Este link não vale mais. Entre na conta e peça outro.";

    private final UsuarioRepository usuarioRepository;
    private final TokenSenhaRepository tokenRepository;
    private final LimitadorTentativas limitador;
    private final CorreioSenha correio;
    private final String urlFront;

    public ConfirmacaoDeEmail(UsuarioRepository usuarioRepository, TokenSenhaRepository tokenRepository,
                              LimitadorTentativas limitador, CorreioSenha correio,
                              @Value("${fretai.front.url}") String urlFront) {
        this.usuarioRepository = usuarioRepository;
        this.tokenRepository = tokenRepository;
        this.limitador = limitador;
        this.correio = correio;
        this.urlFront = urlFront;
    }

    /** Roda na transação do cadastro. Quem veio pelo Google já tem o e-mail confirmado por ele. */
    @EventListener
    public void contaCriada(ContaCriada evento) {
        usuarioRepository.findById(evento.usuarioId()).filter(u -> !u.emailConfirmado()).ifPresent(this::enviarLink);
    }

    @Transactional
    public void pedirLink(UUID usuarioId) {
        Usuario usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Conta não encontrada."));
        if (usuario.emailConfirmado()) {
            throw new ConflitoException("O seu e-mail já está confirmado.");
        }
        limitador.reservar("email|" + usuarioId, MAXIMO_POR_CONTA);
        enviarLink(usuario);
    }

    /**
     * Usar o link de novo depois de confirmado também dá certo: para quem volta ao e-mail e toca outra vez, dizer que o
     * link não vale daria a entender que a conta não está confirmada.
     */
    @Transactional
    public void confirmar(String token) {
        Instant agora = Instant.now();
        TokenSenha registro = tokenRepository.findByHashAndFinalidade(AuthService.hash(token), FinalidadeToken.EMAIL)
                .orElseThrow(() -> new RegraNegocioException(LINK_INVALIDO));
        Usuario usuario = usuarioRepository.findById(registro.getUsuarioId())
                .filter(Usuario::isAtivo)
                .orElseThrow(() -> new RegraNegocioException(LINK_INVALIDO));
        if (usuario.emailConfirmado()) {
            return;
        }
        if (!registro.valido(agora)) {
            throw new RegraNegocioException(LINK_INVALIDO);
        }
        usuario.confirmarEmail();
        registro.usar(agora);
    }

    private void enviarLink(Usuario usuario) {
        Instant agora = Instant.now();
        tokenRepository.invalidarAbertos(usuario.getId(), FinalidadeToken.EMAIL, agora);
        String token = AuthService.tokenNovo();
        tokenRepository.save(new TokenSenha(FinalidadeToken.EMAIL, usuario.getId(), AuthService.hash(token),
                agora.plus(VALIDADE)));
        correio.enviarConfirmacao(usuario.getEmail(), usuario.getNome(),
                urlFront + "/confirmar-email?token=" + token);
    }
}

package br.com.fretai.auth.application;

import br.com.fretai.auth.domain.CorreioSenha;
import br.com.fretai.auth.domain.FinalidadeToken;
import br.com.fretai.auth.domain.RefreshTokenRepository;
import br.com.fretai.auth.domain.TokenSenha;
import br.com.fretai.auth.domain.TokenSenhaRepository;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.usuario.domain.Usuario;
import br.com.fretai.usuario.domain.UsuarioRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Esqueci a senha. O pedido sempre parece igual por fora, exista a conta ou não; o link vale uma hora e
 * uma vez, e a troca derruba todas as sessões abertas, para quem estava com a senha antiga sair.
 * Serve também para quem entrou só com o Google criar uma senha.
 */
@Service
public class SenhaService {

    private static final Duration VALIDADE = Duration.ofHours(1);
    /** Links por caixa de e-mail na janela, venham de onde vierem. */
    private static final int MAXIMO_POR_CAIXA = 15;
    private static final String LINK_INVALIDO = "Este link não vale mais. Peça outro na tela de entrar.";

    private final UsuarioRepository usuarioRepository;
    private final TokenSenhaRepository tokenSenhaRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final LimitadorTentativas limitador;
    private final CorreioSenha correio;
    private final String urlFront;

    public SenhaService(UsuarioRepository usuarioRepository, TokenSenhaRepository tokenSenhaRepository,
                        RefreshTokenRepository refreshTokenRepository, PasswordEncoder passwordEncoder,
                        LimitadorTentativas limitador, CorreioSenha correio,
                        @Value("${fretai.front.url}") String urlFront) {
        this.usuarioRepository = usuarioRepository;
        this.tokenSenhaRepository = tokenSenhaRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.limitador = limitador;
        this.correio = correio;
        this.urlFront = urlFront;
    }

    /**
     * Cada pedido conta como tentativa: depois do limite, o mesmo 429 do login, para ninguém encher a caixa de
     * alguém. Conta por origem e e-mail, como no login: só pelo e-mail, qualquer um trancaria o dono da conta. O
     * teto da caixa é maior e vale para quem troca de IP; quem chega nele já tem links válidos na caixa.
     *
     * @param origem IP de quem chamou
     */
    @Transactional
    public void pedirLink(String email, String origem) {
        String normalizado = email.trim().toLowerCase(Locale.ROOT);
        String chave = "senha|" + origem + "|" + normalizado;
        limitador.verificar(chave);
        limitador.registrarFalha(chave);
        limitador.reservar("senha|" + normalizado, MAXIMO_POR_CAIXA);
        usuarioRepository.findByEmailIgnoreCase(normalizado).filter(Usuario::isAtivo).ifPresent(usuario -> {
            Instant agora = Instant.now();
            tokenSenhaRepository.invalidarAbertos(usuario.getId(), FinalidadeToken.SENHA, agora);
            String token = AuthService.tokenNovo();
            tokenSenhaRepository.save(new TokenSenha(FinalidadeToken.SENHA, usuario.getId(), AuthService.hash(token),
                    agora.plus(VALIDADE)));
            correio.enviarLink(usuario.getEmail(), usuario.getNome(), urlFront + "/nova-senha?token=" + token);
        });
    }

    @Transactional
    public void definirSenha(String token, String senha) {
        Instant agora = Instant.now();
        TokenSenha registro = tokenSenhaRepository
                .findByHashAndFinalidade(AuthService.hash(token), FinalidadeToken.SENHA)
                .filter(t -> t.valido(agora))
                .orElseThrow(() -> new RegraNegocioException(LINK_INVALIDO));
        Usuario usuario = usuarioRepository.findById(registro.getUsuarioId())
                .filter(Usuario::isAtivo)
                .orElseThrow(() -> new RegraNegocioException(LINK_INVALIDO));
        usuario.definirSenha(passwordEncoder.encode(senha));
        // O link chegou na caixa dela: o e-mail também está provado.
        usuario.confirmarEmail();
        registro.usar(agora);
        refreshTokenRepository.revogarTodos(usuario.getId());
    }
}

package br.com.fretai.auth.application;

import br.com.fretai.auth.application.dto.EuResponse;
import br.com.fretai.auth.application.dto.LoginRequest;
import br.com.fretai.auth.application.dto.SessaoAberta;
import br.com.fretai.auth.application.dto.TokensResponse;
import br.com.fretai.auth.domain.EmissorToken;
import br.com.fretai.auth.domain.RefreshToken;
import br.com.fretai.auth.domain.RefreshTokenRepository;
import br.com.fretai.shared.exception.CadastroNecessarioException;
import br.com.fretai.shared.exception.CredenciaisInvalidasException;
import br.com.fretai.shared.seguranca.IdentidadeGoogle;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.shared.seguranca.VerificadorGoogle;
import br.com.fretai.usuario.domain.Usuario;
import br.com.fretai.usuario.domain.UsuarioRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Login, renovação e logout. O access token é curto (minutos) e cai quando a versão da
 * sessão do usuário sobe; o refresh token é longo, fica no banco e é revogado um a um.
 */
@Service
public class AuthService {

    private static final String CREDENCIAIS_INVALIDAS = "E-mail ou senha incorretos.";
    private static final SecureRandom ALEATORIO = new SecureRandom();

    private final UsuarioRepository usuarioRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmissorToken emissorToken;
    private final LimitadorTentativas limitador;
    private final VerificadorGoogle verificadorGoogle;
    private final Duration validadeRefresh;
    /** Hash de mentira: e-mail inexistente também paga o custo do BCrypt, e o tempo de resposta não entrega quem tem conta. */
    private final String hashFalso;

    public AuthService(UsuarioRepository usuarioRepository, RefreshTokenRepository refreshTokenRepository,
                       PasswordEncoder passwordEncoder, EmissorToken emissorToken, LimitadorTentativas limitador,
                       VerificadorGoogle verificadorGoogle,
                       @Value("${fretai.jwt.validade-refresh:30d}") Duration validadeRefresh) {
        this.usuarioRepository = usuarioRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.emissorToken = emissorToken;
        this.limitador = limitador;
        this.verificadorGoogle = verificadorGoogle;
        this.validadeRefresh = validadeRefresh;
        this.hashFalso = passwordEncoder.encode("senha-que-ninguem-usa");
    }

    /**
     * @param origem IP de quem chamou; entra na chave do limitador junto com o e-mail
     * @throws CredenciaisInvalidasException e-mail inexistente, senha errada ou conta desativada
     *         (sempre a mesma mensagem, para não revelar quais e-mails existem)
     */
    @Transactional
    public SessaoAberta login(LoginRequest request, String origem) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String chave = origem + "|" + email;
        limitador.verificar(chave);

        Usuario usuario = usuarioRepository.findByEmailIgnoreCase(email).orElse(null);
        // Exatamente um BCrypt em qualquer caminho: o tempo de resposta não diz se o e-mail existe.
        boolean senhaConfere;
        // Conta só com Google também paga o BCrypt falso, para não revelar que existe.
        if (usuario != null && usuario.temSenha()) {
            senhaConfere = usuario.confereSenha(request.senha(), passwordEncoder);
        } else {
            passwordEncoder.matches(request.senha(), hashFalso);
            senhaConfere = false;
        }
        if (!senhaConfere || !usuario.isAtivo()) {
            limitador.registrarFalha(chave);
            throw new CredenciaisInvalidasException(CREDENCIAIS_INVALIDAS);
        }
        limitador.registrarSucesso(chave);
        return emitir(usuario);
    }

    /**
     * Entra com a conta Google. Acha a conta pelo sub do Google e, na primeira vez, pelo e-mail
     * (que o Google já verificou), e liga as duas. Sem conta, pede o cadastro.
     *
     * @throws CadastroNecessarioException ninguém com esse Google nem esse e-mail
     */
    @Transactional
    public SessaoAberta entrarComGoogle(String credencial) {
        IdentidadeGoogle google = verificadorGoogle.verificar(credencial);
        Optional<Usuario> jaLigada = usuarioRepository.findByGoogleSub(google.sub());
        Usuario usuario = jaLigada
                .or(() -> usuarioRepository.findByEmailIgnoreCase(google.email()))
                .orElseThrow(() -> new CadastroNecessarioException(google.email(), google.nome()));
        if (!usuario.isAtivo()) {
            throw new CredenciaisInvalidasException("Esta conta está desativada.");
        }
        // Ligando agora, pelo e-mail: o Google prova que esta pessoa é dona do e-mail, mas a senha da conta
        // foi escolhida por quem preencheu o cadastro. O e-mail confirmado não basta: o dono pode ter aberto o link
        // sem reparar que a conta não era dele. Se foi outra pessoa que criou a conta, ela continuaria entrando pela
        // senha. A senha some e as sessões abertas caem; quem a criou de verdade pede uma nova pelo link.
        if (jaLigada.isEmpty() && usuario.temSenha()) {
            usuario.removerSenha();
            refreshTokenRepository.revogarTodos(usuario.getId());
        }
        usuario.vincularGoogle(google.sub());
        return emitir(usuario);
    }

    /**
     * Troca um refresh token válido por um par novo. Se volta um token trocado há tempo, alguém guardou uma
     * cópia: todas as sessões do usuário caem. Um token que caiu por saída ou senha nova só é recusado: é o
     * aparelho antigo tentando seguir, e derrubar tudo tiraria também quem acabou de entrar.
     * A revogação em massa grava mesmo que a exceção desfaça o resto.
     *
     * @param refreshToken nulo quando o navegador não mandou o cookie
     */
    @Transactional(noRollbackFor = CredenciaisInvalidasException.class)
    public SessaoAberta renovar(String refreshToken) {
        RefreshToken atual = Optional.ofNullable(refreshToken)
                .flatMap(token -> refreshTokenRepository.findByHash(hash(token)))
                .orElseThrow(() -> new CredenciaisInvalidasException("Sessão inválida. Faça login de novo."));
        Instant agora = Instant.now();
        if (atual.reusado(agora)) {
            refreshTokenRepository.revogarTodos(atual.getUsuarioId());
            // O access token de quem copiou a sessão também cai, sem esperar a validade dele.
            usuarioRepository.findById(atual.getUsuarioId()).ifPresent(Usuario::derrubarSessoes);
            throw new CredenciaisInvalidasException("Sessão inválida. Faça login de novo.");
        }
        if (!atual.valido(agora)) {
            throw new CredenciaisInvalidasException("Sessão expirada. Faça login de novo.");
        }
        Usuario usuario = usuarioRepository.findById(atual.getUsuarioId())
                .filter(Usuario::isAtivo)
                .orElseThrow(() -> new CredenciaisInvalidasException("Sessão inválida. Faça login de novo."));
        atual.trocar(agora);
        return emitir(usuario);
    }

    /** O token diz quem é; o nome e o e-mail vêm do cadastro, que pode ter mudado depois do login. */
    @Transactional(readOnly = true)
    public EuResponse eu(UsuarioLogado quem) {
        Usuario usuario = usuarioRepository.findById(quem.id())
                .orElseThrow(() -> new CredenciaisInvalidasException("Sessão inválida. Faça login de novo."));
        return new EuResponse(quem.id(), quem.papel(), quem.empresaId(), usuario.getNome(), usuario.getEmail(),
                usuario.temSenha(), usuario.emailConfirmado());
    }

    /** @param refreshToken nulo quando o navegador não mandou o cookie: não há sessão a encerrar */
    @Transactional
    public void sair(String refreshToken) {
        if (refreshToken != null) {
            refreshTokenRepository.findByHash(hash(refreshToken)).ifPresent(RefreshToken::revogar);
        }
    }

    private SessaoAberta emitir(Usuario dono) {
        UsuarioLogado usuario = dono.comoUsuarioLogado();
        String refresh = tokenNovo();
        refreshTokenRepository.save(new RefreshToken(usuario.id(), hash(refresh), Instant.now().plus(validadeRefresh)));

        return new SessaoAberta(new TokensResponse(emissorToken.emitir(usuario, dono.getVersaoSessao()), "Bearer",
                emissorToken.validade().toSeconds(), usuario.id(), usuario.papel(), usuario.empresaId()), refresh);
    }

    /** Um segredo que ninguém adivinha, para o cookie da sessão e para os links que saem por e-mail. */
    static String tokenNovo() {
        byte[] bytes = new byte[32];
        ALEATORIO.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 indisponível na JVM", e);
        }
    }
}

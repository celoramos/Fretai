package br.com.fretai.auth.api;

import br.com.fretai.auth.application.AuthService;
import br.com.fretai.auth.application.ConfirmacaoDeEmail;
import br.com.fretai.auth.application.SenhaService;
import br.com.fretai.auth.application.dto.ConfirmacaoEmailRequest;
import br.com.fretai.auth.application.dto.PedidoLinkSenhaRequest;
import br.com.fretai.auth.application.dto.SenhaNovaRequest;
import br.com.fretai.auth.application.dto.EuResponse;
import br.com.fretai.auth.application.dto.GoogleLoginRequest;
import br.com.fretai.auth.application.dto.LoginRequest;
import br.com.fretai.auth.application.dto.SessaoAberta;
import br.com.fretai.auth.application.dto.TokensResponse;
import br.com.fretai.shared.api.OrigemDaRequisicao;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final SenhaService senhaService;
    private final ConfirmacaoDeEmail confirmacaoDeEmail;
    private final CookieSessao cookie;

    AuthController(AuthService authService, SenhaService senhaService,
                   ConfirmacaoDeEmail confirmacaoDeEmail, CookieSessao cookie) {
        this.authService = authService;
        this.senhaService = senhaService;
        this.confirmacaoDeEmail = confirmacaoDeEmail;
        this.cookie = cookie;
    }

    /** Esqueci a senha. Sempre 204, exista a conta ou não: a resposta não entrega quem tem cadastro. */
    @PostMapping("/senha/link")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pedirLinkSenha(@Valid @RequestBody PedidoLinkSenhaRequest request, HttpServletRequest http) {
        senhaService.pedirLink(request.email(), OrigemDaRequisicao.de(http));
    }

    /** Grava a senha nova com o token do link. Link usado, vencido ou desconhecido: 422. */
    @PostMapping("/senha/nova")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void definirSenha(@Valid @RequestBody SenhaNovaRequest request) {
        senhaService.definirSenha(request.token(), request.senha());
    }

    /** Manda de novo o link que confirma o e-mail de quem está logado. 409 se já está confirmado. */
    @PostMapping("/email/link")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pedirLinkEmail(@AuthenticationPrincipal UsuarioLogado quem) {
        confirmacaoDeEmail.pedirLink(quem.id());
    }

    /** Pública: a pessoa pode abrir o link noutro aparelho, sem estar logada. Link vencido ou desconhecido: 422. */
    @PostMapping("/email/confirmacao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmarEmail(@Valid @RequestBody ConfirmacaoEmailRequest request) {
        confirmacaoDeEmail.confirmar(request.token());
    }

    @PostMapping("/login")
    public ResponseEntity<TokensResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        return abrir(authService.login(request, OrigemDaRequisicao.de(http)));
    }

    /** Entrar com Google. 404 com e-mail e nome quando a pessoa ainda não tem conta. */
    @PostMapping("/google")
    public ResponseEntity<TokensResponse> entrarComGoogle(@Valid @RequestBody GoogleLoginRequest request) {
        return abrir(authService.entrarComGoogle(request.credencial()));
    }

    /** Access token novo a partir do cookie, que é trocado junto. Sem cookie, ou com um que não vale mais: 401. */
    @PostMapping("/refresh")
    public ResponseEntity<TokensResponse> renovar(@CookieValue(name = CookieSessao.NOME, required = false) String sessao) {
        return abrir(authService.renovar(sessao));
    }

    /** Pública: o cookie já diz qual sessão encerrar, e quem sai pode estar com o access token vencido. */
    @PostMapping("/logout")
    public ResponseEntity<Void> sair(@CookieValue(name = CookieSessao.NOME, required = false) String sessao) {
        authService.sair(sessao);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie.apagado()).build();
    }

    private ResponseEntity<TokensResponse> abrir(SessaoAberta sessao) {
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie.com(sessao.refreshToken()))
                .body(sessao.tokens());
    }

    @GetMapping("/eu")
    /** Quem está logado, com nome e e-mail para o menu da conta. */
    public EuResponse eu(@AuthenticationPrincipal UsuarioLogado usuario) {
        return authService.eu(usuario);
    }
}

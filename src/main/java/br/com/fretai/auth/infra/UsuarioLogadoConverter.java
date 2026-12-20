package br.com.fretai.auth.infra;

import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.domain.UsuarioRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;

/**
 * Transforma o JWT validado em {@link UsuarioLogado}, que é o que os controllers
 * recebem em {@code @AuthenticationPrincipal}. Ninguém fora daqui lida com JWT.
 *
 * <p>A assinatura diz que o token é nosso, mas não que ainda vale: a conta pode ter sido desativada ou ter
 * trocado a senha depois. Por isso confere a versão da sessão no banco (uma leitura pela chave primária).
 *
 * <p>Não é um {@code @Component} de propósito: o Spring MVC registraria este Converter na conversão de
 * parâmetros dos controllers.
 */
class UsuarioLogadoConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private final UsuarioRepository usuarios;

    UsuarioLogadoConverter(UsuarioRepository usuarios) {
        this.usuarios = usuarios;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        UUID id = UUID.fromString(jwt.getSubject());
        Number versao = jwt.getClaim(JwtEmissorToken.CLAIM_VERSAO);
        boolean vale = versao != null
                && usuarios.versaoDaSessao(id).filter(atual -> atual == versao.intValue()).isPresent();
        if (!vale) {
            // Vira 401, e o app tenta renovar: se a sessão caiu de verdade, o refresh também é recusado.
            throw new InvalidBearerTokenException("Sessão encerrada.");
        }
        String empresa = jwt.getClaimAsString(JwtEmissorToken.CLAIM_EMPRESA);
        UsuarioLogado usuario = new UsuarioLogado(id,
                Papel.valueOf(jwt.getClaimAsString(JwtEmissorToken.CLAIM_PAPEL)),
                empresa == null ? null : UUID.fromString(empresa));
        return new Autenticado(usuario, jwt);
    }

    static final class Autenticado extends AbstractAuthenticationToken {

        private final UsuarioLogado usuario;
        private final Jwt jwt;

        Autenticado(UsuarioLogado usuario, Jwt jwt) {
            super(List.of(new SimpleGrantedAuthority("ROLE_" + usuario.papel().name())));
            this.usuario = usuario;
            this.jwt = jwt;
            setAuthenticated(true);
        }

        @Override
        public Object getCredentials() {
            return jwt;
        }

        @Override
        public Object getPrincipal() {
            return usuario;
        }

        @Override
        public String getName() {
            return usuario.id().toString();
        }
    }
}

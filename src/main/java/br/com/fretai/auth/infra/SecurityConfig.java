package br.com.fretai.auth.infra;

import br.com.fretai.usuario.domain.UsuarioRepository;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.DelegatingRequestMatcherHeaderWriter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

/**
 * API sem sessão: cada requisição traz o access token. O que é público está
 * listado aqui; todo o resto exige login. Regras de "quem pode mexer em quê"
 * ficam nos controllers ({@code @PreAuthorize}) e nos services (dono do recurso).
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
class SecurityConfig {

    /**
     * A API devolve JSON e arquivos, nunca página: se uma resposta for aberta como página, nada roda nela.
     * Imagem e PDF (os links de arquivo) continuam abrindo.
     */
    private static final String CSP_DA_API = "default-src 'none'; img-src 'self'; object-src 'self'; "
            + "style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

    @Bean
    SecurityFilterChain filtroSeguranca(HttpSecurity http, UsuarioRepository usuarios) throws Exception {
        http
                // O access token vai no cabeçalho, que outro site não consegue mandar. O único cookie (CookieSessao)
                // é SameSite=Strict e só serve para renovar e sair: sem CSRF a proteger.
                .csrf(AbstractHttpConfigurer::disable)
                // Somam-se aos padrões do Spring Security: nosniff, X-Frame-Options, no-store e HSTS (em HTTPS).
                .headers(h -> h
                        .referrerPolicy(r -> r.policy(ReferrerPolicy.NO_REFERRER))
                        // Só em /api: a página do Swagger (dev) precisa dos scripts dela.
                        .addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(
                                PathPatternRequestMatcher.pathPattern("/api/**"),
                                new StaticHeadersWriter("Content-Security-Policy", CSP_DA_API))))
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(rotas -> rotas
                        // Renovar e sair se autenticam pelo cookie da sessão.
                        .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/google", "/api/auth/refresh",
                                "/api/auth/logout", "/api/auth/senha/link", "/api/auth/senha/nova",
                                "/api/auth/email/confirmacao").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/clientes", "/api/motoristas", "/api/empresas").permitAll()
                        // Consulta de CNPJ (formulário de cadastro), feriados e calendário: dados públicos.
                        .requestMatchers(HttpMethod.GET, "/api/empresas/{cnpj:[0-9A-Za-z.\\-]{14,18}}").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/feriados/**", "/api/calendario/**").permitAll()
                        // Conferência do comprovante de renda pelo banco: o código de 12 caracteres é a chave.
                        .requestMatchers(HttpMethod.GET, "/api/comprovantes-renda/*").permitAll()
                        // Link assinado de arquivo: a permissão foi conferida quando o link foi gerado.
                        .requestMatchers(HttpMethod.GET, "/api/arquivos/*").permitAll()
                        // Webhook do PSP: autenticado pelo token/assinatura que o gateway confere.
                        .requestMatchers(HttpMethod.POST, "/api/webhooks/pagamentos").permitAll()
                        // Contestação do recebedor, que não tem conta: autenticada pelo código que ele recebeu.
                        .requestMatchers(HttpMethod.POST, "/api/canhotos/contestacao").permitAll()
                        // Fora de dev e test o springdoc está desligado (application.yml) e aqui só há 404.
                        .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                        .requestMatchers("/actuator/health", "/actuator/info").permitAll()
                        .requestMatchers("/error").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(rs -> rs
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(new UsuarioLogadoConverter(usuarios)))
                        .authenticationEntryPoint(RespostaErroSeguranca.naoAutenticado()))
                .exceptionHandling(e -> e
                        .authenticationEntryPoint(RespostaErroSeguranca.naoAutenticado())
                        .accessDeniedHandler(RespostaErroSeguranca.acessoNegado()));
        return http.build();
    }
}

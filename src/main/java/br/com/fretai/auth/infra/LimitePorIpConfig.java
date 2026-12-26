package br.com.fretai.auth.infra;

import br.com.fretai.auth.application.LimitadorTentativas;
import br.com.fretai.shared.api.OrigemDaRequisicao;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Teto de pedidos por IP nas rotas que qualquer um chama sem login: cadastro em massa, chute de senha em muitas
 * contas, caixa de e-mail cheia de links e consulta externa em rajada. Passou do teto: 429 com Retry-After.
 *
 * <p>Os números são folgados de propósito: no celular, muita gente sai pelo mesmo IP da operadora (CGNAT). A
 * janela é a do {@link LimitadorTentativas}. É um interceptor, e não um filtro, para o erro sair no formato do
 * resto da API.
 */
@Configuration
class LimitePorIpConfig {

    record Regra(String metodo, String caminho, int maximo) {
    }

    static final List<Regra> REGRAS = List.of(
            new Regra("POST", "/api/auth/login", 100),
            new Regra("POST", "/api/auth/google", 100),
            // O app renova cada vez que abre; não há o que adivinhar aqui (o token tem 256 bits).
            new Regra("POST", "/api/auth/refresh", 3000),
            new Regra("POST", "/api/auth/logout", 600),
            new Regra("POST", "/api/auth/senha/link", 20),
            new Regra("POST", "/api/auth/senha/nova", 30),
            new Regra("POST", "/api/auth/email/confirmacao", 30),
            new Regra("POST", "/api/clientes", 20),
            new Regra("POST", "/api/motoristas", 20),
            new Regra("POST", "/api/empresas", 20),
            new Regra("POST", "/api/canhotos/contestacao", 20),
            new Regra("GET", "/api/comprovantes-renda/*", 60),
            new Regra("GET", "/api/empresas/{cnpj:[0-9A-Za-z.\\-]{14,18}}", 60),
            new Regra("GET", "/api/feriados/**", 120),
            new Regra("GET", "/api/calendario/**", 120));

    @Bean
    @ConditionalOnProperty(name = "fretai.limite-ip.habilitado", havingValue = "true", matchIfMissing = true)
    WebMvcConfigurer limitePorIp(LimitadorTentativas limitador) {
        return new WebMvcConfigurer() {
            @Override
            public void addInterceptors(InterceptorRegistry registro) {
                REGRAS.forEach(regra -> registro.addInterceptor(new Limite(limitador, regra))
                        .addPathPatterns(regra.caminho()));
            }
        };
    }

    private record Limite(LimitadorTentativas limitador, Regra regra) implements HandlerInterceptor {

        @Override
        public boolean preHandle(HttpServletRequest http, HttpServletResponse resposta, Object destino) {
            if (regra.metodo().equals(http.getMethod())) {
                limitador.reservar("ip|" + regra.metodo() + regra.caminho() + "|" + OrigemDaRequisicao.de(http),
                        regra.maximo());
            }
            return true;
        }
    }
}

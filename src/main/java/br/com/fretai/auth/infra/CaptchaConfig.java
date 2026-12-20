package br.com.fretai.auth.infra;

import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.infra.RestClients;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Prova de que é gente (Cloudflare Turnstile) nas rotas abertas que criam conta ou mandam e-mail. Só liga com
 * {@code FRETAI_CAPTCHA_SEGREDO}. O app manda o token num cabeçalho, e quem confere é o servidor: cada token vale uma
 * vez e por cinco minutos.
 *
 * <p>É um interceptor para a consulta de fora acontecer antes do controller, e portanto fora de qualquer transação.
 * Roda depois do {@link LimitePorIpConfig}: quem já passou do teto nem chega à Cloudflare.
 */
@Configuration
class CaptchaConfig {

    static final String CABECALHO = "X-Captcha";
    static final List<String> CAMINHOS = List.of(
            "/api/clientes", "/api/motoristas", "/api/empresas", "/api/auth/senha/link");

    @Bean
    WebMvcConfigurer captcha(@Value("${fretai.captcha.segredo:}") String segredo,
                             @Value("${fretai.captcha.url:https://challenges.cloudflare.com}") String url,
                             @Value("${fretai.captcha.timeout:5s}") Duration timeout) {
        return new WebMvcConfigurer() {
            @Override
            public void addInterceptors(InterceptorRegistry registro) {
                if (!segredo.isBlank()) {
                    registro.addInterceptor(new Captcha(RestClients.comTimeout(url, timeout).build(), segredo))
                            .addPathPatterns(CAMINHOS).order(1);
                }
            }
        };
    }

    private record Captcha(RestClient turnstile, String segredo) implements HandlerInterceptor {

        private static final Logger log = LoggerFactory.getLogger(CaptchaConfig.class);
        private static final int TAMANHO_MAXIMO = 2048;

        private record Resposta(boolean success, @JsonProperty("error-codes") List<String> erros) {
        }

        @Override
        public boolean preHandle(HttpServletRequest http, HttpServletResponse resposta, Object destino) {
            if ("POST".equals(http.getMethod()) && !ehGente(http.getHeader(CABECALHO))) {
                throw new RegraNegocioException("Não deu para confirmar que você não é um robô. Tente de novo.");
            }
            return true;
        }

        private boolean ehGente(String token) {
            if (token == null || token.isBlank() || token.length() > TAMANHO_MAXIMO) {
                return false;
            }
            MultiValueMap<String, String> pedido = new LinkedMultiValueMap<>();
            pedido.add("secret", segredo);
            pedido.add("response", token);
            try {
                Resposta resposta = turnstile.post().uri("/turnstile/v0/siteverify")
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(pedido)
                        .retrieve().body(Resposta.class);
                if (resposta != null && !resposta.success()) {
                    log.warn("Captcha recusado: {}", resposta.erros());
                    return false;
                }
                return true;
            } catch (HttpClientErrorException e) {
                log.error("A Cloudflare recusou a consulta do captcha ({}): confira o FRETAI_CAPTCHA_SEGREDO.", e.getStatusCode());
                return false;
            } catch (RestClientException e) {
                // Cloudflare fora do ar não pode fechar o cadastro: o teto por IP continua valendo.
                log.warn("Captcha sem resposta da Cloudflare, pedido aceito sem a prova: {}", e.getMessage());
                return true;
            }
        }
    }
}

package br.com.fretai;

import br.com.fretai.support.ServidorHttpFalso;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Nos outros testes o captcha fica desligado, que é o padrão sem FRETAI_CAPTCHA_SEGREDO. */
@SpringBootTest(properties = "fretai.captcha.segredo=segredo-do-widget")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Verificação contra robôs no cadastro e no link de senha")
class CaptchaIntegrationTest {

    private static final ServidorHttpFalso CLOUDFLARE = new ServidorHttpFalso();

    @Autowired private MockMvc mvc;

    @DynamicPropertySource
    static void cloudflare(DynamicPropertyRegistry propriedades) {
        propriedades.add("fretai.captcha.url", CLOUDFLARE::url);
    }

    @AfterAll
    static void parar() {
        CLOUDFLARE.close();
    }

    @Test
    @DisplayName("Sem token, ou com um grande demais, recusa sem nem perguntar à Cloudflare")
    void semToken() throws Exception {
        int antes = CLOUDFLARE.chamadas().size();

        pedirLink(null).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(containsString("não é um robô")));
        pedirLink("x".repeat(2049)).andExpect(status().isUnprocessableContent());
        for (String cadastro : new String[]{"/api/clientes", "/api/motoristas", "/api/empresas"}) {
            mvc.perform(post(cadastro).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnprocessableContent());
        }

        assertEquals(antes, CLOUDFLARE.chamadas().size());
    }

    @Test
    @DisplayName("Token bom passa, e a Cloudflare recebe o segredo e o token")
    void tokenBom() throws Exception {
        CLOUDFLARE.responder(200, "{\"success\": true, \"error-codes\": [], \"hostname\": \"fretai.com.br\"}");

        pedirLink("token-bom").andExpect(status().isNoContent());

        assertEquals("POST /turnstile/v0/siteverify", CLOUDFLARE.chamadas().getLast());
        assertEquals("secret=segredo-do-widget&response=token-bom", CLOUDFLARE.ultimoCorpo());
    }

    @Test
    @DisplayName("Token repetido ou inventado, e segredo errado, recusam")
    void tokenRuim() throws Exception {
        CLOUDFLARE.responder(200, "{\"success\": false, \"error-codes\": [\"timeout-or-duplicate\"]}");
        pedirLink("token-repetido").andExpect(status().isUnprocessableContent());

        CLOUDFLARE.responder(400, "{\"success\": false, \"error-codes\": [\"invalid-input-secret\"]}");
        pedirLink("token-bom").andExpect(status().isUnprocessableContent());
    }

    @Test
    @DisplayName("Cloudflare fora do ar não fecha o cadastro")
    void cloudflareForaDoAr() throws Exception {
        CLOUDFLARE.responder(503, "");
        pedirLink("token").andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("Entrar não pede a verificação")
    void loginLivre() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"ninguem.captcha@email.com\", \"senha\": \"qualquer1\"}"))
                .andExpect(status().isUnauthorized());
    }

    private ResultActions pedirLink(String token) throws Exception {
        MockHttpServletRequestBuilder pedido = post("/api/auth/senha/link").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\": \"captcha@email.com\"}");
        return mvc.perform(token == null ? pedido : pedido.header("X-Captcha", token));
    }
}

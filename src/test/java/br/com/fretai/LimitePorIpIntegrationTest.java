package br.com.fretai;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.calendario.domain.FeriadoGateway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** Nos outros testes o limite fica desligado: todos os pedidos saem do mesmo endereço. */
@SpringBootTest(properties = "fretai.limite-ip.habilitado=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Limite de pedidos por IP nas rotas abertas")
class LimitePorIpIntegrationTest {

    private static final int LIMITE_DE_LINKS = 20;

    @Autowired private MockMvc mvc;

    @MockitoBean private FeriadoGateway feriadoGateway;

    @Test
    @DisplayName("Trocar de e-mail a cada pedido não escapa do limite; outro IP não é afetado")
    void trocarDeEmailNaoEscapa() throws Exception {
        for (int i = 0; i < LIMITE_DE_LINKS; i++) {
            pedirLink("203.0.113.10", "robo" + i + "@email.com").andExpect(status().isNoContent());
        }

        pedirLink("203.0.113.10", "robo.novo@email.com")
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER));
        pedirLink("203.0.113.11", "pessoa@email.com").andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("Trocar de IP a cada pedido não enche a caixa de alguém")
    void trocarDeIpNaoEncheACaixa() throws Exception {
        for (int i = 0; i < 15; i++) {
            pedirLink("198.51.100." + i, "vitima@email.com").andExpect(status().isNoContent());
        }

        pedirLink("198.51.100.99", "vitima@email.com").andExpect(status().isTooManyRequests());
        pedirLink("198.51.100.99", "outra.pessoa@email.com").andExpect(status().isNoContent());
    }

    private ResultActions pedirLink(String ip, String email) throws Exception {
        return mvc.perform(post("/api/auth/senha/link").with(pedido -> {
            pedido.setRemoteAddr(ip);
            return pedido;
        }).contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"%s\"}".formatted(email)));
    }
}

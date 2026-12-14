package br.com.fretai;

import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.support.Login;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * As métricas de liquidez são do administrador. Mesma configuração do ContatoDoMotoristaIntegrationTest, para
 * reaproveitar o contexto (e o administrador que ele cria).
 */
@SpringBootTest(properties = {
        "fretai.admin.email=admin.contato@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=53197420888"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Métricas de liquidez do administrador")
class LiquidezIntegrationTest {

    @Autowired private MockMvc mvc;

    @MockitoBean private EmpresaGateway empresaGateway;

    @Test
    @DisplayName("Só o administrador lê; o período vai de 1 a 90 dias")
    void soAdministrador() throws Exception {
        mvc.perform(get("/api/admin/liquidez")).andExpect(status().isUnauthorized());

        RequestPostProcessor admin = Login.como(mvc, "admin.contato@fretai.dev", "senhaDoAdmin123");
        mvc.perform(get("/api/admin/liquidez").param("dias", "7").with(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.publicados").isNumber())
                .andExpect(jsonPath("$.porPraca").isArray())
                .andExpect(jsonPath("$.travados").isArray());
        mvc.perform(get("/api/admin/liquidez").param("dias", "91").with(admin))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Toda resposta leva o código da requisição; o do balanceador vale se for limpo")
    void codigoDaRequisicao() throws Exception {
        mvc.perform(get("/actuator/health").header("X-Request-Id", "balanceador-1234"))
                .andExpect(header().string("X-Request-Id", "balanceador-1234"));
        mvc.perform(get("/actuator/health").header("X-Request-Id", "x injetado=1"))
                .andExpect(header().string("X-Request-Id", matchesPattern("[0-9a-f-]{36}")));
        mvc.perform(get("/actuator/health")).andExpect(header().exists("X-Request-Id"));
    }
}

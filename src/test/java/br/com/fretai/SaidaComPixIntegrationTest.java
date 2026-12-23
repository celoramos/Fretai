package br.com.fretai;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.support.CenarioSaida.FreteAceito;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static br.com.fretai.support.CenarioSaida.conferir;
import static br.com.fretai.support.CenarioSaida.freteAceito;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Com a exigência do Pix ligada, que é o padrão da aplicação (os outros testes a desligam). */
@SpringBootTest(properties = "fretai.pagamento.exigir-pix-na-saida=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("A carga só sai com o Pix confirmado")
class SaidaComPixIntegrationTest {

    private static final String SEM_PIX =
            "O Pix deste frete ainda não foi confirmado. A carga só sai com o pagamento garantido.";
    private static final byte[] ROSTO = {0, 0, (byte) 0x80, 0x3F};

    @Autowired private MockMvc mvc;

    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private VerificadorFacial verificador;

    @BeforeEach
    void simular() {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("12.4"), true));
        when(verificador.provedor()).thenReturn("teste");
        when(verificador.conferirComImagem(anyList(), any()))
                .thenReturn(new ResultadoRosto(true, true, 0.97, 0.85, ROSTO));
        when(verificador.conferirComEmbedding(anyList(), any()))
                .thenReturn(new ResultadoRosto(true, true, 0.97, 0.10, ROSTO));
    }

    @Test
    @DisplayName("Sem cobrança ou com o Pix ainda não pago → 422; confirmado, a viagem começa")
    void soSaiComPixConfirmado() throws Exception {
        FreteAceito c = freteAceito(mvc, false);

        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId()).with(c.motorista()))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(SEM_PIX));

        String cobrancaId = cobrar(c);
        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId()).with(c.motorista()))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(SEM_PIX));
        mvc.perform(get("/api/fretes/{id}", c.freteId()).with(c.motorista()))
                .andExpect(jsonPath("$.status").value("ACEITO"));

        pagar(cobrancaId);
        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId()).with(c.motorista()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_TRANSITO"));
        mvc.perform(get("/api/fretes/{id}/pagamento", c.freteId()).with(c.motorista()))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"));
    }

    @Test
    @DisplayName("O contratante que libera a saída na mão também precisa ter pago")
    void liberacaoNaMaoTambemExigePix() throws Exception {
        FreteAceito c = freteAceito(mvc, true);
        mvc.perform(conferir(c.freteId()).with(c.motorista())).andExpect(jsonPath("$.aprovada").value(false));

        mvc.perform(post("/api/fretes/{id}/saida/liberacao", c.freteId()).with(c.cliente()))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(SEM_PIX));

        pagar(cobrar(c));
        mvc.perform(post("/api/fretes/{id}/saida/liberacao", c.freteId()).with(c.cliente()))
                .andExpect(status().isOk());
    }

    private String cobrar(FreteAceito c) throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", c.motoristaId()).with(c.motorista())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"chavePix\": \"+5511988887777\", \"senhaAtual\": \"senhaForte1\"}")).andExpect(status().isOk());
        return JsonPath.read(mvc.perform(post("/api/fretes/{id}/pagamento", c.freteId()).with(c.cliente()))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.cobrancaId");
    }

    private void pagar(String cobrancaId) throws Exception {
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"idEvento": "evt-%s", "tipo": "PAGAMENTO_CONFIRMADO", "cobrancaId": "%s"}"""
                                .formatted(UUID.randomUUID(), cobrancaId)))
                .andExpect(status().isOk());
    }
}

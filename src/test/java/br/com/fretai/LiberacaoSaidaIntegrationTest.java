package br.com.fretai;

import static br.com.fretai.support.CenarioSaida.conferir;
import static br.com.fretai.support.CenarioSaida.freteAceito;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.identidade.domain.AcessoIdentidadeRepository;
import br.com.fretai.identidade.domain.ArquivoIdentidade;
import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.support.CenarioSaida.FreteAceito;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = "fretai.rosto.exigir-identidade=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("O contratante libera a saída quando o rosto não bate, depois de ver a CNH")
class LiberacaoSaidaIntegrationTest {

    private static final byte[] ROSTO = {0, 0, (byte) 0x80, 0x3F};

    @Autowired private MockMvc mvc;
    @Autowired private AcessoIdentidadeRepository acessos;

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
    @DisplayName("Depois de uma selfie que não bateu, o contratante libera: a viagem começa em nome dele")
    void liberarDepoisDaFalha() throws Exception {
        FreteAceito c = freteAceito(mvc, true);
        mvc.perform(conferir(c.freteId()).with(c.motorista())).andExpect(jsonPath("$.aprovada").value(false));

        mvc.perform(post("/api/fretes/{id}/saida/liberacao", c.freteId()).with(c.cliente()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_TRANSITO"));

        mvc.perform(get("/api/fretes/{id}/eventos", c.freteId()).with(c.cliente()))
                .andExpect(jsonPath("$[-1].para").value("EM_TRANSITO"))
                .andExpect(jsonPath("$[-1].autorPapel").value("CLIENTE"))
                .andExpect(jsonPath("$[-1].autorId").value(c.clienteId()))
                .andExpect(jsonPath("$[-1].observacao").value("Saída liberada pelo contratante, sem conferência facial."));
    }

    @Test
    @DisplayName("Sem nenhuma selfie que falhou, não há o que liberar → 422")
    void liberarSemFalha() throws Exception {
        FreteAceito c = freteAceito(mvc, true);

        mvc.perform(post("/api/fretes/{id}/saida/liberacao", c.freteId()).with(c.cliente()))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(
                        "Só dá para liberar a saída depois de uma conferência do rosto que falhou."));
    }

    @Test
    @DisplayName("Frete que não pede o rosto não tem liberação → 422")
    void freteSemMarcacao() throws Exception {
        FreteAceito c = freteAceito(mvc, false);

        mvc.perform(post("/api/fretes/{id}/saida/liberacao", c.freteId()).with(c.cliente()))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    @DisplayName("Depois que a carga saiu, liberar de novo → 409")
    void liberarDepoisDeSaido() throws Exception {
        FreteAceito c = freteAceito(mvc, true);
        mvc.perform(conferir(c.freteId()).with(c.motorista()));
        mvc.perform(post("/api/fretes/{id}/saida/liberacao", c.freteId()).with(c.cliente()))
                .andExpect(status().isOk());

        mvc.perform(post("/api/fretes/{id}/saida/liberacao", c.freteId()).with(c.cliente()))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("O motorista não libera a própria saída → 403")
    void motoristaTentaLiberar() throws Exception {
        FreteAceito c = freteAceito(mvc, true);
        mvc.perform(conferir(c.freteId()).with(c.motorista()));

        mvc.perform(post("/api/fretes/{id}/saida/liberacao", c.freteId()).with(c.motorista()))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/fretes/{id}", c.freteId()).with(c.cliente()))
                .andExpect(jsonPath("$.status").value("ACEITO"));
    }

    @Test
    @DisplayName("O contratante vê a CNH do motorista do seu frete, e o acesso fica registrado")
    void contratanteVeCnhERegistraAcesso() throws Exception {
        FreteAceito c = freteAceito(mvc, true);

        mvc.perform(post("/api/motoristas/{id}/identidade/cnh/link", c.motoristaId()).with(c.cliente()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.url").exists())
                .andExpect(jsonPath("$.expiraEm").exists());

        UUID cliente = UUID.fromString(c.clienteId());
        assertEquals(1, acessos.findAll().stream()
                .filter(a -> a.getUsuarioId().equals(cliente) && a.getArquivo() == ArquivoIdentidade.CNH)
                .count());
    }

    @Test
    @DisplayName("O próprio motorista vê a CNH que enviou")
    void motoristaVeAPropriaCnh() throws Exception {
        FreteAceito c = freteAceito(mvc, true);

        mvc.perform(post("/api/motoristas/{id}/identidade/cnh/link", c.motoristaId()).with(c.motorista()))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Quem não fechou frete com o motorista não vê a CNH dele → 403")
    void outroContratanteNaoVeCnh() throws Exception {
        FreteAceito c = freteAceito(mvc, true);
        FreteAceito outro = freteAceito(mvc, true);

        mvc.perform(post("/api/motoristas/{id}/identidade/cnh/link", c.motoristaId()).with(outro.cliente()))
                .andExpect(status().isForbidden());
    }
}

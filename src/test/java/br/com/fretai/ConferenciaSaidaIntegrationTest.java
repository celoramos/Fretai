package br.com.fretai;

import static br.com.fretai.support.CenarioSaida.conferir;
import static br.com.fretai.support.CenarioSaida.freteAceito;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import br.com.fretai.support.CenarioSaida.FreteAceito;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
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
@DisplayName("Conferência do rosto na saída da carga")
class ConferenciaSaidaIntegrationTest {

    private static final byte[] ROSTO = {0, 0, (byte) 0x80, 0x3F};

    @Autowired private MockMvc mvc;

    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private VerificadorFacial verificador;
    @MockitoBean private Notificador notificador;

    @BeforeEach
    void simular() {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("12.4"), true));
        when(verificador.provedor()).thenReturn("teste");
        when(verificador.conferirComImagem(anyList(), any())).thenReturn(medida(0.85));
        when(verificador.conferirComEmbedding(anyList(), any())).thenReturn(medida(0.90));
    }

    @Test
    @DisplayName("Frete marcado: iniciar sem a selfie → 422")
    void freteMarcadoIniciarSemConferencia() throws Exception {
        FreteAceito c = freteAceito(mvc, true);

        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId()).with(c.motorista()))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(
                        "Este frete pede a conferência do rosto na saída. Tire a selfie antes de iniciar."));
    }

    @Test
    @DisplayName("Selfie bate: a viagem começa, e a trilha diz que o rosto foi conferido")
    void conferenciaAprovadaIniciaComObservacao() throws Exception {
        FreteAceito c = freteAceito(mvc, true);

        mvc.perform(conferir(c.freteId()).with(c.motorista()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aprovada").value(true))
                .andExpect(jsonPath("$.falhaTecnica").value(false))
                .andExpect(jsonPath("$.tentativasRestantes").value(2));
        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId()).with(c.motorista()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_TRANSITO"));

        mvc.perform(get("/api/fretes/{id}/eventos", c.freteId()).with(c.cliente()))
                .andExpect(jsonPath("$[-1].para").value("EM_TRANSITO"))
                .andExpect(jsonPath("$[-1].observacao").value("Rosto conferido na saída."));
        mvc.perform(get("/api/fretes/{id}/conferencia-facial", c.freteId()).with(c.cliente()))
                .andExpect(jsonPath("$.exigida").value(true))
                .andExpect(jsonPath("$.conferida").value(true))
                .andExpect(jsonPath("$.falhou").value(false));
    }

    @Test
    @DisplayName("Frete sem marcação: a viagem começa direto, sem selfie")
    void freteSemMarcacaoIniciaDireto() throws Exception {
        FreteAceito c = freteAceito(mvc, false);

        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId()).with(c.motorista()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_TRANSITO"));
    }

    @Test
    @DisplayName("Frete sem marcação: a selfie da saída → 422")
    void freteSemMarcacaoConferenciaResponde422() throws Exception {
        FreteAceito c = freteAceito(mvc, false);

        mvc.perform(conferir(c.freteId()).with(c.motorista()))
                .andExpect(status().isUnprocessableContent());
        verify(verificador, never()).conferirComEmbedding(anyList(), any());
    }

    @Test
    @DisplayName("Três selfies que não batem; a quarta nem chega ao serviço de rosto → 422")
    void quartaTentativaResponde422SemChamarVerificador() throws Exception {
        when(verificador.conferirComEmbedding(anyList(), any())).thenReturn(medida(0.10));
        FreteAceito c = freteAceito(mvc, true);

        for (int restantes = 2; restantes >= 0; restantes--) {
            mvc.perform(conferir(c.freteId()).with(c.motorista()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.aprovada").value(false))
                    .andExpect(jsonPath("$.tentativasRestantes").value(restantes));
        }
        mvc.perform(conferir(c.freteId()).with(c.motorista()))
                .andExpect(status().isUnprocessableContent());

        verify(verificador, times(3)).conferirComEmbedding(anyList(), any());
    }

    @Test
    @DisplayName("Serviço de rosto fora do ar conta como falha: o contratante pode liberar")
    void servicoForaContaComoFalha() throws Exception {
        when(verificador.conferirComEmbedding(anyList(), any())).thenThrow(new ServicoExternoIndisponivelException(
                "Conferência facial indisponível", "A conferência facial está fora do ar.", null));
        FreteAceito c = freteAceito(mvc, true);

        mvc.perform(conferir(c.freteId()).with(c.motorista()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aprovada").value(false))
                .andExpect(jsonPath("$.falhaTecnica").value(true));
        mvc.perform(get("/api/fretes/{id}/conferencia-facial", c.freteId()).with(c.cliente()))
                .andExpect(jsonPath("$.falhou").value(true));
    }

    @Test
    @DisplayName("A primeira falha avisa o contratante, uma vez só")
    void primeiraFalhaAvisaContratanteUmaVez() throws Exception {
        when(verificador.conferirComEmbedding(anyList(), any())).thenReturn(medida(0.10));
        FreteAceito c = freteAceito(mvc, true);

        mvc.perform(conferir(c.freteId()).with(c.motorista())).andExpect(status().isOk());
        mvc.perform(conferir(c.freteId()).with(c.motorista())).andExpect(status().isOk());

        verify(notificador, times(1)).enviar(argThat(m -> m.tipo() == TipoNotificacao.SAIDA_NAO_CONFERIDA
                && m.texto().contains("não bateu") && m.texto().contains(c.nomeMotorista())));
    }

    @Test
    @DisplayName("Só o motorista do frete tira a selfie da saída → 403 para os outros")
    void outroMotoristaNaoConfere() throws Exception {
        FreteAceito c = freteAceito(mvc, true);
        FreteAceito outro = freteAceito(mvc, true);

        mvc.perform(conferir(c.freteId()).with(outro.motorista())).andExpect(status().isForbidden());
        mvc.perform(conferir(c.freteId()).with(c.cliente())).andExpect(status().isForbidden());
    }

    private static ResultadoRosto medida(double similaridade) {
        return new ResultadoRosto(true, true, 0.97, similaridade, ROSTO);
    }
}

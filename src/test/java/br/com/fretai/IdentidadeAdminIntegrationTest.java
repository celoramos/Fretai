package br.com.fretai;

import static br.com.fretai.support.CenarioSaida.cadastroFacial;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.VerificacaoIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
import br.com.fretai.support.CenarioSaida;
import br.com.fretai.support.CenarioSaida.Motorista;
import br.com.fretai.support.Login;
import br.com.fretai.usuario.domain.MotoristaRepository;
import com.jayway.jsonpath.JsonPath;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@SpringBootTest(properties = {
        "fretai.admin.email=admin.rosto@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=37123456823"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Rostos em revisão: a fila do admin, o selo no perfil e a desativação")
class IdentidadeAdminIntegrationTest {

    private static final byte[] ROSTO = {0, 0, (byte) 0x80, 0x3F};
    private static final Path ARQUIVOS = Path.of("target/arquivos-teste/identidade");

    @Autowired private MockMvc mvc;
    @Autowired private VerificacaoIdentidadeRepository verificacoes;
    @Autowired private MotoristaRepository motoristas;
    @MockitoBean private VerificadorFacial verificador;
    @MockitoBean private Notificador notificador;

    private RequestPostProcessor admin;

    @BeforeEach
    void preparar() throws Exception {
        when(verificador.provedor()).thenReturn("teste");
        when(verificador.conferirComImagem(anyList(), any())).thenReturn(medida(0.85));
        admin = Login.como(mvc, "admin.rosto@fretai.dev", "senhaDoAdmin123");
    }

    @Test
    @DisplayName("A fila mostra só quem está em revisão, do mais antigo para o mais novo")
    void filaMostraSoEmRevisao() throws Exception {
        Motorista emRevisao = emRevisao();
        Motorista aprovado = CenarioSaida.motorista(mvc);
        mvc.perform(cadastroFacial(aprovado.id()).with(aprovado.login()));
        CenarioSaida.aprovarRosto(mvc, aprovado.id());

        String fila = mvc.perform(get("/api/identidades/pendentes").with(admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        List<String> motoristas = JsonPath.read(fila, "$[*].motoristaId");
        assertTrue(motoristas.contains(emRevisao.id()));
        assertFalse(motoristas.contains(aprovado.id()));
        List<String> nomes = JsonPath.read(fila, "$[?(@.motoristaId == '%s')].nomeMotorista".formatted(emRevisao.id()));
        assertTrue(nomes.contains(emRevisao.nome()));
    }

    @Test
    @DisplayName("A fila traz o nome e o CPF mascarado da conta, para comparar com a CNH, e se o rosto bateu")
    void filaTrazOsDadosDaContaParaCompararComACnh() throws Exception {
        Motorista bateu = CenarioSaida.motorista(mvc);
        mvc.perform(cadastroFacial(bateu.id()).with(bateu.login()))
                .andExpect(jsonPath("$.status").value("EM_REVISAO"));
        Motorista naoBateu = emRevisao();
        when(verificador.conferirComImagem(anyList(), any())).thenReturn(medida(null));
        Motorista semRostoNaCnh = CenarioSaida.motorista(mvc);
        mvc.perform(cadastroFacial(semRostoNaCnh.id()).with(semRostoNaCnh.login()));
        when(verificador.conferirComImagem(anyList(), any()))
                .thenReturn(new ResultadoRosto(true, false, 0.31, 0.85, ROSTO));
        Motorista fotoDaTela = CenarioSaida.motorista(mvc);
        mvc.perform(cadastroFacial(fotoDaTela.id()).with(fotoDaTela.login()));

        String fila = mvc.perform(get("/api/identidades/pendentes").with(admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        assertEquals(List.of(true), daFila(fila, bateu, "rostoBateu"));
        assertEquals(List.of(false), daFila(fila, naoBateu, "rostoBateu"));
        assertEquals(List.of(false), daFila(fila, semRostoNaCnh, "rostoBateu"));
        assertEquals(List.of(false), daFila(fila, fotoDaTela, "rostoBateu"));
        assertEquals(List.of(bateu.nome()), daFila(fila, bateu, "nomeMotorista"));
        String cpf = motoristas.findById(UUID.fromString(bateu.id())).orElseThrow().getCpf();
        assertEquals(List.of("***." + cpf.substring(3, 6) + "." + cpf.substring(6, 9) + "-**"),
                daFila(fila, bateu, "cpfMascarado"));
        assertFalse(fila.contains(cpf));
    }

    @Test
    @DisplayName("A decisão não sai mais na hora: o motorista é avisado quando ela sai, com o motivo da recusa")
    void motoristaEAvisadoDaDecisao() throws Exception {
        Motorista aprovado = CenarioSaida.motorista(mvc);
        mvc.perform(cadastroFacial(aprovado.id()).with(aprovado.login()));
        Motorista recusado = emRevisao();
        verify(notificador, never()).enviar(argThat(m -> m.tipo().name().startsWith("ROSTO_")));

        mvc.perform(post("/api/identidades/{id}/aprovacao", idNaFila(aprovado)).with(admin))
                .andExpect(status().isOk());
        mvc.perform(post("/api/identidades/{id}/recusa", idNaFila(recusado)).with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"A CNH é de outra pessoa.\"}"))
                .andExpect(status().isOk());

        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.ROSTO_CONFERIDO
                && m.telefone().equals("11988887777") && m.parametros().isEmpty()));
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.ROSTO_RECUSADO
                && m.parametros().equals(List.of("A CNH é de outra pessoa."))));
    }

    @Test
    @DisplayName("O admin vê a selfie em revisão, aprova, e a selfie some")
    void aprovarApagaSelfie() throws Exception {
        Motorista m = emRevisao();
        String id = idNaFila(m);
        assertTrue(temSelfie(m));

        mvc.perform(post("/api/identidades/{id}/selfie/link", id).with(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.url").exists());
        mvc.perform(post("/api/identidades/{id}/aprovacao", id).with(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APROVADA"));

        assertFalse(temSelfie(m));
        mvc.perform(get("/api/motoristas/{id}/identidade", m.id()).with(m.login()))
                .andExpect(jsonPath("$.status").value("APROVADA"));
        mvc.perform(post("/api/identidades/{id}/selfie/link", id).with(admin))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    @DisplayName("Recusado: o motorista lê o motivo e pode enviar de novo")
    void recusarMostraMotivoAoMotorista() throws Exception {
        Motorista m = emRevisao();
        String id = idNaFila(m);

        mvc.perform(post("/api/identidades/{id}/recusa", id).with(admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motivo\": \"A CNH é de outra pessoa.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RECUSADA"));

        assertFalse(temSelfie(m));
        mvc.perform(get("/api/motoristas/{id}/identidade", m.id()).with(m.login()))
                .andExpect(jsonPath("$.status").value("RECUSADA"))
                .andExpect(jsonPath("$.motivoRecusa").value("A CNH é de outra pessoa."));
        mvc.perform(cadastroFacial(m.id()).with(m.login()))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("Recusar sem motivo → 400")
    void recusarSemMotivo() throws Exception {
        String id = idNaFila(emRevisao());

        mvc.perform(post("/api/identidades/{id}/recusa", id).with(admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motivo\": \"  \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Quem não é admin não vê a fila nem decide → 403")
    void naoAdmin() throws Exception {
        Motorista m = emRevisao();
        String id = idNaFila(m);

        mvc.perform(get("/api/identidades/pendentes").with(m.login())).andExpect(status().isForbidden());
        mvc.perform(post("/api/identidades/{id}/aprovacao", id).with(m.login())).andExpect(status().isForbidden());
        mvc.perform(post("/api/identidades/{id}/selfie/link", id).with(m.login())).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("O perfil público mostra se o rosto foi conferido")
    void perfilMostraRostoConferido() throws Exception {
        Motorista conferido = CenarioSaida.motorista(mvc);
        mvc.perform(cadastroFacial(conferido.id()).with(conferido.login()));
        CenarioSaida.aprovarRosto(mvc, conferido.id());
        Motorista naoConferido = emRevisao();

        mvc.perform(get("/api/motoristas/{id}/perfil", conferido.id()).with(admin))
                .andExpect(jsonPath("$.rostoConferido").value(true))
                .andExpect(jsonPath("$.rostoConferidoEm").exists());
        mvc.perform(get("/api/motoristas/{id}/perfil", naoConferido.id()).with(admin))
                .andExpect(jsonPath("$.rostoConferido").value(false))
                .andExpect(jsonPath("$.rostoConferidoEm").doesNotExist());
    }

    @Test
    @DisplayName("Conta desativada no meio da revisão: a selfie e o rosto guardado são apagados")
    void desativarEmRevisaoApagaSelfieEEmbedding() throws Exception {
        Motorista m = emRevisao();
        assertTrue(temSelfie(m));

        mvc.perform(delete("/api/motoristas/{id}", m.id()).with(m.login()))
                .andExpect(status().is2xxSuccessful());

        assertFalse(temSelfie(m));
        VerificacaoIdentidade v = verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(UUID.fromString(m.id()))
                .orElseThrow();
        assertNull(v.getChaveSelfie());
        assertNull(v.getEmbeddingCifrado());
    }

    // ---------- auxiliares ----------

    private Motorista emRevisao() throws Exception {
        when(verificador.conferirComImagem(anyList(), any())).thenReturn(medida(0.12));
        Motorista m = CenarioSaida.motorista(mvc);
        mvc.perform(cadastroFacial(m.id()).with(m.login())).andExpect(jsonPath("$.status").value("EM_REVISAO"));
        when(verificador.conferirComImagem(anyList(), any())).thenReturn(medida(0.85));
        return m;
    }

    private static List<Object> daFila(String fila, Motorista m, String campo) {
        return JsonPath.read(fila, "$[?(@.motoristaId == '%s')].%s".formatted(m.id(), campo));
    }

    private String idNaFila(Motorista m) throws Exception {
        String fila = mvc.perform(get("/api/identidades/pendentes").with(admin))
                .andReturn().getResponse().getContentAsString();
        List<String> ids = JsonPath.read(fila, "$[?(@.motoristaId == '%s')].id".formatted(m.id()));
        return ids.getFirst();
    }

    private static boolean temSelfie(Motorista m) throws IOException {
        Path pasta = ARQUIVOS.resolve(m.id());
        if (!Files.isDirectory(pasta)) {
            return false;
        }
        try (Stream<Path> arquivos = Files.list(pasta)) {
            return arquivos.anyMatch(p -> p.getFileName().toString().contains("-selfie."));
        }
    }

    private static ResultadoRosto medida(Double similaridade) {
        return new ResultadoRosto(true, true, 0.97, similaridade, ROSTO);
    }
}

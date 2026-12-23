package br.com.fretai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import br.com.fretai.support.CenarioSaida;
import br.com.fretai.support.Login;
import com.jayway.jsonpath.JsonPath;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Cadastro facial do motorista: selfie contra a CNH")
class IdentidadeIntegrationTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};
    private static final byte[] ROSTO = {0, 0, (byte) 0x80, 0x3F};
    private static final Path ARQUIVOS = Path.of("target/arquivos-teste/identidade");

    @Autowired private MockMvc mvc;
    @MockitoBean private VerificadorFacial verificador;

    @BeforeEach
    void verificadorAprova() {
        when(verificador.provedor()).thenReturn("teste");
        when(verificador.conferirComImagem(anyList(), any())).thenReturn(medida(0.85));
    }

    @Test
    @DisplayName("Rosto bate com a CNH: mesmo assim espera alguém conferir de quem é a CNH")
    void rostoQueBateTambemVaiParaRevisao() throws Exception {
        String id = cadastrarMotorista("73049586184", "rosto.aprovado@email.com", "IDE1A23");
        RequestPostProcessor motorista = Login.como(mvc, "rosto.aprovado@email.com");

        mvc.perform(enviar(id).with(motorista))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("EM_REVISAO"))
                .andExpect(jsonPath("$.enviadaEm").exists());
        mvc.perform(get("/api/motoristas/{id}/identidade", id).with(motorista))
                .andExpect(jsonPath("$.status").value("EM_REVISAO"));

        List<String> arquivos = arquivosDe(id);
        assertEquals(2, arquivos.size());
        assertTrue(arquivos.stream().anyMatch(a -> a.endsWith("-cnh.jpg")));
        assertTrue(arquivos.stream().anyMatch(a -> a.endsWith("-selfie.jpg")));
    }

    @Test
    @DisplayName("Rosto não bate: vai para a revisão, e aí a selfie fica até o admin decidir")
    void cadastroReprovadoVaiParaRevisao() throws Exception {
        when(verificador.conferirComImagem(anyList(), any())).thenReturn(medida(0.12));
        String id = cadastrarMotorista("84150697230", "rosto.revisao@email.com", "IDE2B34");

        mvc.perform(enviar(id).with(Login.como(mvc, "rosto.revisao@email.com")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("EM_REVISAO"));

        assertTrue(arquivosDe(id).stream().anyMatch(a -> a.endsWith("-selfie.jpg")));
    }

    @Test
    @DisplayName("Sem conferência ainda: a situação é NENHUMA")
    void semCadastroFacial() throws Exception {
        String id = cadastrarMotorista("95261708303", "rosto.nenhum@email.com", "IDE3C45");

        mvc.perform(get("/api/motoristas/{id}/identidade", id).with(Login.como(mvc, "rosto.nenhum@email.com")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("NENHUMA"));
    }

    @Test
    @DisplayName("Quadro que não é imagem → 422, sem chamar o serviço de rosto")
    void quadroQueNaoEImagem() throws Exception {
        String id = cadastrarMotorista("16372819430", "rosto.texto@email.com", "IDE4D56");

        mvc.perform(multipart("/api/motoristas/{id}/identidade", id)
                        .file(new MockMultipartFile("cnh", "cnh.jpg", "image/jpeg", JPEG))
                        .file(quadro()).file(quadro())
                        .file(new MockMultipartFile("quadros", "q.jpg", "image/jpeg", "texto".getBytes()))
                        .with(Login.como(mvc, "rosto.texto@email.com")))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    @DisplayName("Selfie sem rosto → 422, para tirar de novo")
    void selfieSemRosto() throws Exception {
        when(verificador.conferirComImagem(anyList(), any()))
                .thenReturn(new ResultadoRosto(false, false, 0.0, null, null));
        String id = cadastrarMotorista("27384920531", "rosto.semrosto@email.com", "IDE5E67");

        mvc.perform(enviar(id).with(Login.como(mvc, "rosto.semrosto@email.com")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Não achamos seu rosto na selfie. Tire de novo, de frente e com luz."));
        assertTrue(arquivosDe(id).isEmpty());
    }

    @Test
    @DisplayName("Já aprovada: um segundo envio → 409")
    void segundoEnvioComAprovada() throws Exception {
        String id = cadastrarMotorista("38495031604", "rosto.duas@email.com", "IDE6F78");
        RequestPostProcessor motorista = Login.como(mvc, "rosto.duas@email.com");
        mvc.perform(enviar(id).with(motorista)).andExpect(status().isCreated());
        CenarioSaida.aprovarRosto(mvc, id);

        mvc.perform(enviar(id).with(motorista)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Seu rosto já foi conferido."));
    }

    @Test
    @DisplayName("Um motorista não envia o rosto no cadastro de outro → 403")
    void outroMotorista() throws Exception {
        String id = cadastrarMotorista("49506142742", "rosto.dono@email.com", "IDE7G89");
        cadastrarMotorista("50617253870", "rosto.intruso@email.com", "IDE8H90");

        mvc.perform(enviar(id).with(Login.como(mvc, "rosto.intruso@email.com")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/motoristas/{id}/identidade", id).with(Login.como(mvc, "rosto.intruso@email.com")))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Serviço de rosto fora do ar → 503, e nada fica gravado")
    void servicoFora() throws Exception {
        when(verificador.conferirComImagem(anyList(), any())).thenThrow(new ServicoExternoIndisponivelException(
                "Conferência facial indisponível", "A conferência facial está fora do ar.", null));
        String id = cadastrarMotorista("61728364981", "rosto.fora@email.com", "IDE9J01");
        RequestPostProcessor motorista = Login.como(mvc, "rosto.fora@email.com");

        mvc.perform(enviar(id).with(motorista)).andExpect(status().isServiceUnavailable());

        mvc.perform(get("/api/motoristas/{id}/identidade", id).with(motorista))
                .andExpect(jsonPath("$.status").value("NENHUMA"));
        assertTrue(arquivosDe(id).isEmpty());
    }

    // ---------- auxiliares ----------

    private static ResultadoRosto medida(double similaridade) {
        return new ResultadoRosto(true, true, 0.97, similaridade, ROSTO);
    }

    private static MockMultipartFile quadro() {
        return new MockMultipartFile("quadros", "quadro.jpg", "image/jpeg", JPEG);
    }

    private static MockMultipartHttpServletRequestBuilder enviar(String motoristaId) {
        return multipart("/api/motoristas/{id}/identidade", motoristaId)
                .file(new MockMultipartFile("cnh", "cnh.jpg", "image/jpeg", JPEG))
                .file(quadro()).file(quadro()).file(quadro());
    }

    private static List<String> arquivosDe(String motoristaId) throws IOException {
        Path pasta = ARQUIVOS.resolve(motoristaId);
        if (!Files.isDirectory(pasta)) {
            return List.of();
        }
        try (Stream<Path> arquivos = Files.list(pasta)) {
            return arquivos.map(p -> p.getFileName().toString()).toList();
        }
    }

    private String cadastrarMotorista(String cpf, String email, String placa) throws Exception {
        String corpo = mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                        {"cpf": "%s", "nome": "Rosa Estradeira", "email": "%s", "senha": "senhaForte1",
                         "telefone": "11988887777", "tipoVeiculo": "CAMINHAO", "placa": "%s"}
                        """.formatted(cpf, email, placa)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(corpo, "$.id");
    }
}

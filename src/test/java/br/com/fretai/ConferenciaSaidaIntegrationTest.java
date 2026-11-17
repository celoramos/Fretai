package br.com.fretai;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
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
import br.com.fretai.support.Login;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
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

@SpringBootTest(properties = "fretai.rosto.exigir-identidade=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Conferência do rosto na saída da carga")
class ConferenciaSaidaIntegrationTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};
    private static final byte[] ROSTO = {0, 0, (byte) 0x80, 0x3F};
    private static final AtomicInteger SEQUENCIA = new AtomicInteger();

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
        Cenario c = cenario(true);

        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId).with(c.motorista))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(
                        "Este frete pede a conferência do rosto na saída. Tire a selfie antes de iniciar."));
    }

    @Test
    @DisplayName("Selfie bate: a viagem começa, e a trilha diz que o rosto foi conferido")
    void conferenciaAprovadaIniciaComObservacao() throws Exception {
        Cenario c = cenario(true);

        mvc.perform(conferir(c.freteId).with(c.motorista))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aprovada").value(true))
                .andExpect(jsonPath("$.falhaTecnica").value(false))
                .andExpect(jsonPath("$.tentativasRestantes").value(2));
        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId).with(c.motorista))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_TRANSITO"));

        mvc.perform(get("/api/fretes/{id}/eventos", c.freteId).with(c.cliente))
                .andExpect(jsonPath("$[-1].para").value("EM_TRANSITO"))
                .andExpect(jsonPath("$[-1].observacao").value("Rosto conferido na saída."));
        mvc.perform(get("/api/fretes/{id}/conferencia-facial", c.freteId).with(c.cliente))
                .andExpect(jsonPath("$.exigida").value(true))
                .andExpect(jsonPath("$.conferida").value(true))
                .andExpect(jsonPath("$.falhou").value(false));
    }

    @Test
    @DisplayName("Frete sem marcação: a viagem começa direto, sem selfie")
    void freteSemMarcacaoIniciaDireto() throws Exception {
        Cenario c = cenario(false);

        mvc.perform(post("/api/fretes/{id}/inicio", c.freteId).with(c.motorista))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EM_TRANSITO"));
    }

    @Test
    @DisplayName("Frete sem marcação: a selfie da saída → 422")
    void freteSemMarcacaoConferenciaResponde422() throws Exception {
        Cenario c = cenario(false);

        mvc.perform(conferir(c.freteId).with(c.motorista))
                .andExpect(status().isUnprocessableContent());
        verify(verificador, never()).conferirComEmbedding(anyList(), any());
    }

    @Test
    @DisplayName("Três selfies que não batem; a quarta nem chega ao serviço de rosto → 422")
    void quartaTentativaResponde422SemChamarVerificador() throws Exception {
        when(verificador.conferirComEmbedding(anyList(), any())).thenReturn(medida(0.10));
        Cenario c = cenario(true);

        for (int restantes = 2; restantes >= 0; restantes--) {
            mvc.perform(conferir(c.freteId).with(c.motorista))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.aprovada").value(false))
                    .andExpect(jsonPath("$.tentativasRestantes").value(restantes));
        }
        mvc.perform(conferir(c.freteId).with(c.motorista))
                .andExpect(status().isUnprocessableContent());

        verify(verificador, times(3)).conferirComEmbedding(anyList(), any());
    }

    @Test
    @DisplayName("Serviço de rosto fora do ar conta como falha: o contratante pode liberar")
    void servicoForaContaComoFalha() throws Exception {
        when(verificador.conferirComEmbedding(anyList(), any())).thenThrow(new ServicoExternoIndisponivelException(
                "Conferência facial indisponível", "A conferência facial está fora do ar.", null));
        Cenario c = cenario(true);

        mvc.perform(conferir(c.freteId).with(c.motorista))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aprovada").value(false))
                .andExpect(jsonPath("$.falhaTecnica").value(true));
        mvc.perform(get("/api/fretes/{id}/conferencia-facial", c.freteId).with(c.cliente))
                .andExpect(jsonPath("$.falhou").value(true));
    }

    @Test
    @DisplayName("A primeira falha avisa o contratante, uma vez só")
    void primeiraFalhaAvisaContratanteUmaVez() throws Exception {
        when(verificador.conferirComEmbedding(anyList(), any())).thenReturn(medida(0.10));
        Cenario c = cenario(true);

        mvc.perform(conferir(c.freteId).with(c.motorista)).andExpect(status().isOk());
        mvc.perform(conferir(c.freteId).with(c.motorista)).andExpect(status().isOk());

        verify(notificador, times(1)).enviar(argThat(m -> m.tipo() == TipoNotificacao.SAIDA_NAO_CONFERIDA
                && m.texto().contains("não bateu") && m.texto().contains(c.nomeMotorista)));
    }

    @Test
    @DisplayName("Só o motorista do frete tira a selfie da saída → 403 para os outros")
    void outroMotoristaNaoConfere() throws Exception {
        Cenario c = cenario(true);
        Cenario outro = cenario(true);

        mvc.perform(conferir(c.freteId).with(outro.motorista)).andExpect(status().isForbidden());
        mvc.perform(conferir(c.freteId).with(c.cliente)).andExpect(status().isForbidden());
    }

    // ---------- auxiliares ----------

    private record Cenario(String freteId, RequestPostProcessor cliente, String nomeMotorista,
                           RequestPostProcessor motorista) {
    }

    /** Cliente pede um frete; um motorista com o rosto conferido aceita direto. */
    private Cenario cenario(boolean exigirRosto) throws Exception {
        int n = SEQUENCIA.incrementAndGet();
        String emailCliente = "saida.cliente" + n + "@email.com";
        String clienteId = JsonPath.read(mvc.perform(post("/api/clientes").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cpf": "%s", "nome": "Carla Cliente", "email": "%s", "senha": "senhaForte1",
                                 "telefone": "11999998888"}""".formatted(cpf(2 * n), emailCliente)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor cliente = Login.como(mvc, emailCliente);
        String freteId = JsonPath.read(mvc.perform(post("/api/fretes").with(cliente)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"clienteId": "%s",
                                 "coleta":  {"cep": "01001-000", "numero": "100"},
                                 "entrega": {"cep": "20040-002", "numero": "50"},
                                 "nomeDestinatario": "Ana Pereira", "telefoneDestinatario": "21977776666",
                                 "descricaoCarga": "Caixa de peças", "pesoKg": 12, "valor": 180.00,
                                 "dataColeta": "2099-01-07", "categoriaVeiculo": "UTILITARIO", "tipoCarga": "CAIXAS",
                                 "exigirRostoNaSaida": %s}""".formatted(clienteId, exigirRosto)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");

        String nomeMotorista = "Motorista Saída " + n;
        String emailMotorista = "saida.motorista" + n + "@email.com";
        String motoristaId = JsonPath.read(mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cpf": "%s", "nome": "%s", "email": "%s", "senha": "senhaForte1",
                                 "telefone": "11988887777", "tipoVeiculo": "CAMINHAO", "placa": "%s"}"""
                                .formatted(cpf(2 * n + 1), nomeMotorista, emailMotorista, placa(n))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor motorista = Login.como(mvc, emailMotorista);
        mvc.perform(multipart("/api/motoristas/{id}/identidade", motoristaId)
                        .file(new MockMultipartFile("cnh", "cnh.jpg", "image/jpeg", JPEG))
                        .file(quadro()).file(quadro()).file(quadro()).with(motorista))
                .andExpect(jsonPath("$.status").value("APROVADA"));
        mvc.perform(post("/api/fretes/{id}/aceite", freteId).with(motorista).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motoristaId\": \"%s\"}".formatted(motoristaId)))
                .andExpect(jsonPath("$.status").value("ACEITO"));
        return new Cenario(freteId, cliente, nomeMotorista, motorista);
    }

    private static MockMultipartHttpServletRequestBuilder conferir(String freteId) {
        return multipart("/api/fretes/{id}/conferencia-facial", freteId).file(quadro()).file(quadro()).file(quadro());
    }

    private static MockMultipartFile quadro() {
        return new MockMultipartFile("quadros", "quadro.jpg", "image/jpeg", JPEG);
    }

    private static ResultadoRosto medida(double similaridade) {
        return new ResultadoRosto(true, true, 0.97, similaridade, ROSTO);
    }

    /** CPF válido e único na suíte: o H2 em memória é o mesmo para todas as classes de teste. */
    static String cpf(int semente) {
        String base = "%09d".formatted(810_000_000 + semente);
        int[] d = new int[11];
        for (int i = 0; i < 9; i++) {
            d[i] = base.charAt(i) - '0';
        }
        for (int n = 9; n <= 10; n++) {
            int soma = 0;
            for (int i = 0; i < n; i++) {
                soma += d[i] * (n + 1 - i);
            }
            int resto = soma * 10 % 11;
            d[n] = resto == 10 ? 0 : resto;
        }
        StringBuilder cpf = new StringBuilder();
        for (int digito : d) {
            cpf.append(digito);
        }
        return cpf.toString();
    }

    private static String placa(int n) {
        return "S" + (char) ('A' + n / 26 % 26) + (char) ('A' + n % 26) + "1A" + "%02d".formatted(n % 100);
    }
}

package br.com.fretai;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.support.Login;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "fretai.habilitacao.exigir-em-frete-de-empresa=true",
        "fretai.admin.email=admin.habilitacao@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=73150698367"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Habilitação ANTT: frete de empresa só fecha com motorista habilitado")
class HabilitacaoIntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
    private static final String CPF_MOTORISTA = "51938476174";
    private static final List<String> DOCUMENTOS = List.of("CNH", "CRLV", "RNTRC", "APOLICE_RCTRC", "APOLICE_RCDC",
            "APOLICE_RCV");

    @Autowired private MockMvc mvc;

    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;
    @MockitoBean private Notificador notificador;

    @BeforeEach
    void simularServicosExternos() {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("50"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                i.getArgument(0), "Habilitada Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
    }

    @Test
    @DisplayName("Sem RNTRC, seguros, categoria e Pix o motorista não propõe; com tudo em dia, propõe")
    void fluxo() throws Exception {
        String empresaId = JsonPath.read(mvc.perform(post("/api/empresas").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cnpj": "81340256000140", "tipo": "EMBARCADOR", "telefone": "1133334444",
                                 "responsavel": {"cpf": "62049587201", "nome": "Responsável",
                                                 "email": "habilitacao@empresa.com", "senha": "senhaForte1",
                                                 "telefone": "11999998888"}}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor empresa = Login.como(mvc, "habilitacao@empresa.com");
        String motoristaId = JsonPath.read(mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cpf": "%s", "nome": "Motorista", "email": "habilitado@email.com", "senha": "senhaForte1",
                                 "telefone": "11988887777", "tipoVeiculo": "CAMINHAO", "placa": "HAB1A11"}
                                """.formatted(CPF_MOTORISTA)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor motorista = Login.como(mvc, "habilitado@email.com");
        RequestPostProcessor admin = Login.como(mvc, "admin.habilitacao@fretai.dev", "senhaDoAdmin123");
        String veiculoId = JsonPath.read(mvc.perform(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"placa": "HAB2B22", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "TRUCK",
                                 "carroceria": "BAU", "numeroEixos": 3, "rastreador": false}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        String freteId = JsonPath.read(mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                                 "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                                 "pesoKg": 5000, "valor": 2500.00, "dataColeta": "2099-03-10"}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        String proposta = """
                {"veiculoId": "%s", "valor": 2400.00, "adiantamentoPercentual": 30}""".formatted(veiculoId);

        // A empresa vê o mesmo checklist que o motorista, sem número de documento nem chave.
        mvc.perform(get("/api/motoristas/{id}/habilitacao", motoristaId).with(empresa))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.habilitado").value(false))
                .andExpect(jsonPath("$.requisitos.length()").value(10))
                .andExpect(jsonPath("$.requisitos[?(@.codigo == 'ROSTO')].atendido").value(true));
        mvc.perform(post("/api/fretes/{id}/propostas", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(proposta))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Habilitação ANTT incompleta"))
                .andExpect(jsonPath("$.detail").value(containsString("Seguro RC-V vigente")))
                .andExpect(jsonPath("$.detail").value(containsString("Chave Pix para receber")));

        // A chave Pix por CPF tem de ser a do próprio motorista.
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chavePix\": \"62049587201\", \"senhaAtual\": \"senhaForte1\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chavePix\": \"" + CPF_MOTORISTA + "\", \"senhaAtual\": \"senhaForte1\"}"))
                .andExpect(status().isOk());
        mvc.perform(put("/api/motoristas/{id}/regulatorio", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"categoriaAntt\": \"TAC\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/motoristas/{id}/regulatorio", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoriaAntt\": \"TAC\", \"enquadramentoFiscal\": \"MEI_CAMINHONEIRO\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categoriaAntt").value("TAC"));

        for (String tipo : DOCUMENTOS) {
            String id = JsonPath.read(mvc.perform(multipart("/api/motoristas/{id}/documentos", motoristaId)
                            .file(new MockMultipartFile("arquivo", "doc.png", "image/png", PNG))
                            .param("tipo", tipo).with(motorista))
                    .andExpect(status().isCreated())
                    .andReturn().getResponse().getContentAsString(), "$.id");
            mvc.perform(post("/api/documentos/{id}/verificacao", id).with(admin)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"validoAte\": \"2099-12-31\"}"))
                    .andExpect(status().isOk());
        }

        mvc.perform(get("/api/motoristas/{id}/habilitacao", motoristaId).with(motorista))
                .andExpect(jsonPath("$.habilitado").value(true));
        mvc.perform(get("/api/motoristas/{id}/perfil", motoristaId).with(empresa))
                .andExpect(jsonPath("$.habilitadoAntt").value(true));
        mvc.perform(post("/api/fretes/{id}/propostas", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(proposta))
                .andExpect(status().isCreated());
    }
}

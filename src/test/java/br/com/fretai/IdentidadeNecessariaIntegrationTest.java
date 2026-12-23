package br.com.fretai;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.support.CenarioSaida;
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

/** Com a exigência ligada (o padrão fora dos testes), sem rosto conferido não se negocia. */
@SpringBootTest(properties = "fretai.rosto.exigir-identidade=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Sem rosto conferido, o motorista não negocia")
class IdentidadeNecessariaIntegrationTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};

    @Autowired private MockMvc mvc;

    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;

    @BeforeEach
    void simularServicosExternos() {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("430.0"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                EmpresaGateway.normalizarCnpj(i.getArgument(0)), "Transportes Rosto Ltda", null, "ATIVA",
                LocalDate.of(2000, 1, 1), "Transporte", "São Paulo", "SP", "01001000"));
    }

    @Test
    @DisplayName("Proposta do motorista sem rosto conferido → 422 IDENTIDADE_NECESSARIA")
    void propostaSemIdentidade() throws Exception {
        Cenario c = cenario("91234567000188", "31000000052", "31765432120", "NEG1A23", "NEG1B23", "neg1");

        mvc.perform(post("/api/fretes/{id}/propostas", c.freteId).with(c.motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(propostaDoMotorista(c.veiculoId)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("IDENTIDADE_NECESSARIA"))
                .andExpect(jsonPath("$.detail").value("Para negociar fretes, seu rosto e sua CNH precisam estar conferidos. Envie ou acompanhe pelo Perfil."));
    }

    @Test
    @DisplayName("Aceite direto sem rosto conferido → 422 IDENTIDADE_NECESSARIA")
    void aceiteDiretoSemIdentidade() throws Exception {
        Cenario c = cenario("92345678000124", "32530864292", "33296296301", "NEG2A23", "NEG2B23", "neg2");

        mvc.perform(post("/api/fretes/{id}/aceite", c.freteId).with(c.motorista)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motoristaId\": \"%s\", \"veiculoId\": \"%s\"}".formatted(c.motoristaId, c.veiculoId)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("IDENTIDADE_NECESSARIA"));
    }

    @Test
    @DisplayName("A empresa não propõe a motorista sem rosto conferido → 422 IDENTIDADE_NECESSARIA")
    void contratantePropoeAMotoristaSemIdentidade() throws Exception {
        Cenario c = cenario("93456789000170", "34061728490", "34827160562", "NEG3A23", "NEG3B23", "neg3");

        mvc.perform(post("/api/fretes/{id}/propostas", c.freteId).with(c.empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"motoristaId": "%s", "valor": 8000.00, "adiantamentoPercentual": 20,
                                 "prazoEntrega": "2099-03-14"}""".formatted(c.motoristaId)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("IDENTIDADE_NECESSARIA"))
                .andExpect(jsonPath("$.detail").value(
                        "Este motorista ainda não conferiu o rosto no Fretaí: ele só negocia depois disso."));
    }

    @Test
    @DisplayName("Enviar o rosto não basta: a proposta só passa depois de conferido")
    void comIdentidadeAprovadaPropostaPassa() throws Exception {
        Cenario c = cenario("94567890000161", "35592592663", "36358024760", "NEG4A23", "NEG4B23", "neg4");
        mvc.perform(multipart("/api/motoristas/{id}/identidade", c.motoristaId)
                        .file(new MockMultipartFile("cnh", "cnh.jpg", "image/jpeg", JPEG))
                        .file(quadro()).file(quadro()).file(quadro())
                        .with(c.motorista))
                .andExpect(jsonPath("$.status").value("EM_REVISAO"));
        mvc.perform(post("/api/fretes/{id}/propostas", c.freteId).with(c.motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(propostaDoMotorista(c.veiculoId)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("IDENTIDADE_NECESSARIA"));
        CenarioSaida.aprovarRosto(mvc, c.motoristaId);

        mvc.perform(post("/api/fretes/{id}/propostas", c.freteId).with(c.motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(propostaDoMotorista(c.veiculoId)))
                .andExpect(status().isCreated());
    }

    // ---------- auxiliares ----------

    private record Cenario(String freteId, RequestPostProcessor empresa, String motoristaId,
                           RequestPostProcessor motorista, String veiculoId) {
    }

    /** Empresa com um frete publicado e um motorista com um bitrem que serve, sem cadastro facial. */
    private Cenario cenario(String cnpj, String cpfEmpresa, String cpfMotorista, String placa, String placaBitrem,
                            String nome) throws Exception {
        String empresaId = JsonPath.read(mvc.perform(post("/api/empresas").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cnpj": "%s", "tipo": "EMBARCADOR", "telefone": "1133334444",
                                 "responsavel": {"cpf": "%s", "nome": "Responsável", "email": "%s.empresa@email.com",
                                                 "senha": "senhaForte1", "telefone": "11999998888"}}
                                """.formatted(cnpj, cpfEmpresa, nome)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor empresa = Login.como(mvc, nome + ".empresa@email.com");
        String freteId = JsonPath.read(mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"coleta":  {"cep": "01001-000", "numero": "100", "latitude": -23.55, "longitude": -46.63},
                                 "entrega": {"cep": "20040-002", "numero": "50", "latitude": -22.90, "longitude": -43.17},
                                 "descricaoCarga": "Soja a granel", "especieCarga": "Soja", "tipoCargaAntt": "GRANEL_SOLIDO",
                                 "pesoKg": 37000, "valor": 8500.00, "valorACombinar": false, "dataColeta": "2099-03-10",
                                 "veiculosAceitos": ["BITREM"], "carroceriasAceitas": ["GRANELEIRO"],
                                 "exigeRastreador": true, "complemento": false}"""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");

        String motoristaId = JsonPath.read(mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cpf": "%s", "nome": "Neto Estradeiro", "email": "%s.motorista@email.com",
                                 "senha": "senhaForte1", "telefone": "11988887777", "tipoVeiculo": "CAMINHAO",
                                 "placa": "%s"}""".formatted(cpfMotorista, nome, placa)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor motorista = Login.como(mvc, nome + ".motorista@email.com");
        String veiculoId = JsonPath.read(mvc.perform(post("/api/motoristas/{id}/veiculos", motoristaId)
                        .with(motorista).contentType(MediaType.APPLICATION_JSON).content("""
                                {"placa": "%s", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "BITREM",
                                 "carroceria": "GRANELEIRO", "numeroEixos": 7, "rastreador": true}""".formatted(placaBitrem)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        return new Cenario(freteId, empresa, motoristaId, motorista, veiculoId);
    }

    private static String propostaDoMotorista(String veiculoId) {
        return """
                {"veiculoId": "%s", "valor": 8400.00, "adiantamentoPercentual": 20, "prazoEntrega": "2099-03-14"}
                """.formatted(veiculoId);
    }

    private static MockMultipartFile quadro() {
        return new MockMultipartFile("quadros", "quadro.jpg", "image/jpeg", JPEG);
    }
}

package br.com.fretai;

import br.com.fretai.calendario.domain.Feriado;
import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** CRUD do marketplace pela API, contra o H2 com as migrations reais. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("API do marketplace: empresas, veículos e fretes publicados")
class MarketplaceApiIntegrationTest {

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
                EmpresaGateway.normalizarCnpj(i.getArgument(0)), "Transportes Teste Ltda", null, "ATIVA",
                LocalDate.of(2000, 1, 1), "Transporte", "São Paulo", "SP", "01001000"));
    }

    @Test
    @DisplayName("Empresa: cadastra, busca por id, consulta CNPJ na Receita, edita e desativa")
    void crudEmpresa() throws Exception {
        String id = cadastrarEmpresa("10101010000177", "AGENCIADOR", "12312312387", "agencia@email.com");
        RequestPostProcessor agencia = Login.como(mvc, "agencia@email.com");

        mvc.perform(get("/api/empresas/{id}", id).with(agencia))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tipo").value("AGENCIADOR"))
                .andExpect(jsonPath("$.razaoSocial").value("Transportes Teste Ltda"));

        // Mesma raiz de URL, formato de CNPJ: vai para a consulta da Receita.
        mvc.perform(get("/api/empresas/{cnpj}", "10101010000177"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.situacaoCadastral").value("ATIVA"));

        mvc.perform(put("/api/empresas/{id}", id).with(agencia).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nomeFantasia\": \"Agência Rápida\", \"telefone\": \"11 3333-0000\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nomeFantasia").value("Agência Rápida"));

        mvc.perform(delete("/api/empresas/{id}", id).with(agencia)).andExpect(status().isForbidden());
        mvc.perform(post("/api/conta/encerramento").with(agencia).contentType(MediaType.APPLICATION_JSON)
                .content("{\"senhaAtual\": \"" + Login.SENHA + "\"}")).andExpect(status().isNoContent());
        mvc.perform(get("/api/empresas/{id}", id).with(agencia)).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("CNPJ repetido → 409")
    void cnpjRepetido() throws Exception {
        cadastrarEmpresa("20202020000152", "EMBARCADOR", "23423423498", "um@email.com");

        mvc.perform(post("/api/empresas").contentType(MediaType.APPLICATION_JSON)
                        .content(empresaJson("20.202.020/0001-52", "EMBARCADOR", "34534534507", "dois@email.com")))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Veículo: cadastra, lista, edita, exclui; a frota de outro motorista é 403")
    void crudVeiculo() throws Exception {
        String motoristaId = cadastrarMotorista("45645645600", "caminhoneiro@email.com", "CAM1A11");
        String outroMotorista = cadastrarMotorista("56756756710", "outro@email.com", "OUT1A11");
        RequestPostProcessor dono = Login.como(mvc, "caminhoneiro@email.com");
        RequestPostProcessor outro = Login.como(mvc, "outro@email.com");

        String veiculoId = JsonPath.read(mvc.perform(post("/api/motoristas/{id}/veiculos", motoristaId).with(dono)
                                .contentType(MediaType.APPLICATION_JSON).content(veiculoJson("BIT2B22", 7)))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.tipo").value("BITREM"))
                        .andReturn().getResponse().getContentAsString(), "$.id");

        // O cadastro já criou o primeiro veículo (CAM1A11); o bitrem é o segundo.
        mvc.perform(get("/api/motoristas/{id}/veiculos", motoristaId).with(dono))
                .andExpect(jsonPath("$.length()").value(2));
        mvc.perform(put("/api/motoristas/{m}/veiculos/{v}", motoristaId, veiculoId).with(dono)
                        .contentType(MediaType.APPLICATION_JSON).content(veiculoJson("BIT2B22", 9)))
                .andExpect(jsonPath("$.numeroEixos").value(9));
        mvc.perform(get("/api/motoristas/{m}/veiculos/{v}", outroMotorista, veiculoId).with(outro))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/motoristas/{id}/veiculos", motoristaId).with(outro))
                .andExpect(status().isForbidden());

        mvc.perform(delete("/api/motoristas/{m}/veiculos/{v}", motoristaId, veiculoId).with(dono))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/motoristas/{id}/veiculos", motoristaId).with(dono))
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    @DisplayName("Frete de empresa: publica, lista paginado, edita; valor e 'a combinar' são exclusivos")
    void freteDeEmpresa() throws Exception {
        String empresaId = cadastrarEmpresa("30303030000138", "EMBARCADOR", "67867867821", "embarcador@email.com");
        RequestPostProcessor embarcador = Login.como(mvc, "embarcador@email.com");

        String freteId = JsonPath.read(mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(embarcador)
                                .contentType(MediaType.APPLICATION_JSON).content(freteJson("8500.00", false)))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.empresa.id").value(empresaId))
                        .andExpect(jsonPath("$.cliente").doesNotExist())
                        .andExpect(jsonPath("$.tipoCargaAntt").value("GRANEL_SOLIDO"))
                        .andExpect(jsonPath("$.veiculosAceitos[0]").value("BITREM"))
                        .andExpect(jsonPath("$.coleta.latitude").value(-23.55))
                        .andExpect(jsonPath("$.distanciaKm").value(430.0))
                        .andReturn().getResponse().getContentAsString(), "$.id");

        mvc.perform(get("/api/fretes/empresa/{id}", empresaId).with(embarcador).param("size", "1").param("sort", "criadoEm,desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(freteId))
                .andExpect(jsonPath("$.page.size").value(1));

        mvc.perform(put("/api/fretes/{id}", freteId).with(embarcador).contentType(MediaType.APPLICATION_JSON)
                        .content(freteJson(null, true)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valorACombinar").value(true))
                .andExpect(jsonPath("$.valor").doesNotExist());

        mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(embarcador).contentType(MediaType.APPLICATION_JSON)
                        .content(freteJson("8500.00", true)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros.valorCoerente").exists());
    }

    @Test
    @DisplayName("Exigência do rosto na saída: a empresa marca ao publicar, muda na edição e trava depois da proposta")
    void exigenciaDeRostoNaSaida() throws Exception {
        String empresaId = cadastrarEmpresa("51515151000113", "EMBARCADOR", "51827364955", "rosto.empresa@email.com");
        RequestPostProcessor embarcador = Login.como(mvc, "rosto.empresa@email.com");

        String freteId = JsonPath.read(mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(embarcador)
                                .contentType(MediaType.APPLICATION_JSON).content(freteJson("8500.00", false, true)))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.exigirRostoNaSaida").value(true))
                        .andReturn().getResponse().getContentAsString(), "$.id");

        mvc.perform(put("/api/fretes/{id}", freteId).with(embarcador).contentType(MediaType.APPLICATION_JSON)
                        .content(freteJson("8500.00", false, false)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exigirRostoNaSaida").value(false));

        String motoristaId = cadastrarMotorista("62938475047", "rosto.motorista@email.com", "ROS1T23");
        RequestPostProcessor motorista = Login.como(mvc, "rosto.motorista@email.com");
        String veiculoId = JsonPath.read(mvc.perform(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                                .contentType(MediaType.APPLICATION_JSON).content(veiculoJson("ROS2T34", 7)))
                        .andExpect(status().isCreated())
                        .andReturn().getResponse().getContentAsString(), "$.id");
        mvc.perform(post("/api/fretes/{id}/propostas", freteId).with(motorista).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"veiculoId": "%s", "valor": 8400.00, "adiantamentoPercentual": 20, "prazoEntrega": "2099-03-14"}
                                """.formatted(veiculoId)))
                .andExpect(status().isCreated());

        mvc.perform(put("/api/fretes/{id}", freteId).with(embarcador).contentType(MediaType.APPLICATION_JSON)
                        .content(freteJson("8500.00", false, true)))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/fretes/{id}", freteId).with(embarcador))
                .andExpect(jsonPath("$.exigirRostoNaSaida").value(false));
    }

    @Test
    @DisplayName("Coleta em feriado soma 13,5% ao valor, o percentual configurado na API")
    void adicionalDeFeriado() throws Exception {
        when(feriadoGateway.nacionaisDoAno(2099)).thenReturn(List.of(new Feriado(LocalDate.of(2099, 3, 10), "Feriado de teste")));
        String empresaId = cadastrarEmpresa("13513513000148", "EMBARCADOR", "13524635717", "feriado@email.com");

        mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(Login.como(mvc, "feriado@email.com"))
                        .contentType(MediaType.APPLICATION_JSON).content(freteJson("8500.00", false)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nomeFeriado").value("Feriado de teste"))
                .andExpect(jsonPath("$.valor").value(8500.0))
                .andExpect(jsonPath("$.adicionalFeriado").value(1147.5))
                .andExpect(jsonPath("$.valorTotal").value(9647.5));
    }

    @Test
    @DisplayName("Ordenar por campo que não é da lista → 400, exista ele na tabela ou não")
    void ordenacaoInvalida() throws Exception {
        RequestPostProcessor empresa = empresaLogada("40404040000113", "78978978932", "ordem@email.com");
        // Ordenar pela senha ou pelo telefone de outra pessoa revelaria, página a página, o que a resposta esconde.
        for (String campo : new String[]{"naoExiste", "cliente.senhaHash", "cliente.telefone"}) {
            mvc.perform(get("/api/fretes").param("sort", campo).with(empresa))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.title").value("Ordenação inválida"));
        }
        mvc.perform(get("/api/fretes").param("sort", "criadoEm,desc").with(empresa)).andExpect(status().isOk());
    }

    // ---------- auxiliares ----------

    private static String empresaJson(String cnpj, String tipo, String cpf, String email) {
        return """
                {"cnpj": "%s", "tipo": "%s", "telefone": "1133334444",
                 "responsavel": {"cpf": "%s", "nome": "Responsável", "email": "%s",
                                 "senha": "senhaForte1", "telefone": "11999998888"}}
                """.formatted(cnpj, tipo, cpf, email);
    }

    private String cadastrarEmpresa(String cnpj, String tipo, String cpf, String email) throws Exception {
        String corpo = mvc.perform(post("/api/empresas").contentType(MediaType.APPLICATION_JSON)
                        .content(empresaJson(cnpj, tipo, cpf, email)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(corpo, "$.id");
    }

    private RequestPostProcessor empresaLogada(String cnpj, String cpf, String email) throws Exception {
        cadastrarEmpresa(cnpj, "EMBARCADOR", cpf, email);
        return Login.como(mvc, email);
    }

    private String cadastrarMotorista(String cpf, String email, String placa) throws Exception {
        String corpo = mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                        {"cpf": "%s", "nome": "José Estradeiro", "email": "%s", "senha": "senhaForte1",
                         "telefone": "11988887777", "tipoVeiculo": "CAMINHAO", "placa": "%s"}
                        """.formatted(cpf, email, placa)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(corpo, "$.id");
    }

    private static String veiculoJson(String placa, int eixos) {
        return """
                {"placa": "%s", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "BITREM", "carroceria": "GRANELEIRO",
                 "numeroEixos": %d, "rastreador": true}
                """.formatted(placa, eixos);
    }

    private static String freteJson(String valor, boolean aCombinar) {
        return freteJson(valor, aCombinar, false);
    }

    private static String freteJson(String valor, boolean aCombinar, boolean exigirRosto) {
        return """
                {"coleta":  {"cep": "01001-000", "numero": "100", "latitude": -23.55, "longitude": -46.63},
                 "entrega": {"cep": "20040-002", "numero": "50", "latitude": -22.90, "longitude": -43.17},
                 "descricaoCarga": "Soja a granel", "especieCarga": "Soja", "tipoCargaAntt": "GRANEL_SOLIDO",
                 "pesoKg": 37000, "valor": %s, "valorACombinar": %s, "dataColeta": "2099-03-10",
                 "veiculosAceitos": ["BITREM"], "carroceriasAceitas": ["GRANELEIRO"],
                 "exigeRastreador": true, "complemento": false, "exigirRostoNaSaida": %s}
                """.formatted(valor, aCombinar, exigirRosto);
    }
}

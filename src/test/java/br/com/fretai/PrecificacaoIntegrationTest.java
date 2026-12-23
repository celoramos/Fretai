package br.com.fretai;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.endereco.domain.Coordenadas;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.support.Login;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Piso e alertas no frete publicado. Rota MT → PA, que nenhum outro teste usa,
 * para a média das "rotas parecidas" depender só dos fretes daqui.
 */
@SpringBootTest(properties = {
        "fretai.admin.email=admin.preco@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=23012345760", "fretai.preco.bloquear-abaixo-do-piso=true"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Piso ANTT e alertas de preço nos fretes")
class PrecificacaoIntegrationTest {

    @Autowired private MockMvc mvc;

    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;

    // Estáticos: o JUnit cria uma instância por teste, e a empresa é cadastrada uma vez só.
    private static RequestPostProcessor empresa;
    private static String empresaId;

    @BeforeEach
    void preparar() throws Exception {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep("78005-000"))
                .thenReturn(new Endereco("78005-000", "Av. Getúlio Vargas", "Centro", "Cuiabá", "MT"));
        when(enderecoGateway.buscarPorCep("66010-000"))
                .thenReturn(new Endereco("66010-000", "Av. Presidente Vargas", "Campina", "Belém", "PA"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("2000"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                i.getArgument(0), "Grãos do Norte Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio de grãos", "Cuiabá", "MT", "78005000"));
        if (empresa == null) {
            empresaId = JsonPath.read(mvc.perform(post("/api/empresas").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"cnpj": "70008147547650", "tipo": "EMBARCADOR", "telefone": "6533334444",
                                     "responsavel": {"cpf": "21481481509", "nome": "Responsável",
                                                     "email": "graos@empresa.com", "senha": "senhaForte1",
                                                     "telefone": "65999998888"}}"""))
                    .andExpect(status().isCreated())
                    .andReturn().getResponse().getContentAsString(), "$.id");
            empresa = Login.como(mvc, "graos@empresa.com");
        }
    }

    @Test
    @DisplayName("Piso calculado com a tabela vigente da ANTT e o menor eixo aceito; abaixo dele, não publica")
    void piso() throws Exception {
        // Carreta = 5 eixos. Granel sólido, 5 eixos (Portaria SUROC 22/2026): CCD 6,8548 e CC 664,83.
        // 2000 km × 6,8548 + 664,83 = 14.374,43.
        mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content(frete("14374.42", "GRANEL_SOLIDO")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Abaixo do piso ANTT"))
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("14.374,43")));

        mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content(frete("14374.43", "GRANEL_SOLIDO")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.preco.pisoMinimo").value(14374.43))
                .andExpect(jsonPath("$.preco.eixosConsiderados").value(5))
                .andExpect(jsonPath("$.preco.coeficientesDeExemplo").value(false))
                .andExpect(jsonPath("$.preco.abaixoDoPiso").value(false));
    }

    @Test
    @DisplayName("Prévia: rota, distância e o mesmo piso do frete publicado, sem gravar nada")
    void previa() throws Exception {
        List<Boolean> emTransacao = new ArrayList<>();
        when(geocodificacaoGateway.localizar(any(), any())).thenAnswer(i -> {
            emTransacao.add(TransactionSynchronizationManager.isActualTransactionActive());
            return Optional.of(new Coordenadas(-15.6, -56.1));
        });

        // Os mesmos 14.374,43 do teste de cima: entre carreta (5 eixos) e carreta LS (6), vale o menor.
        mvc.perform(previaDe(empresaId).param("tipoCargaAntt", "GRANEL_SOLIDO")
                        .param("veiculosAceitos", "CARRETA_LS", "CARRETA").with(empresa))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coleta.cidade").value("Cuiabá"))
                .andExpect(jsonPath("$.coleta.uf").value("MT"))
                .andExpect(jsonPath("$.entrega.cidade").value("Belém"))
                .andExpect(jsonPath("$.distanciaKm").value(2000.0))
                .andExpect(jsonPath("$.distanciaEstimada").value(false))
                .andExpect(jsonPath("$.pisoMinimo").value(14374.43))
                .andExpect(jsonPath("$.eixosConsiderados").value(5))
                .andExpect(jsonPath("$.coeficientesDeExemplo").value(false));

        // Qualquer caminhão: 2 eixos. 2000 × 4,0738 + 451,84 = 8.599,44.
        mvc.perform(previaDe(empresaId).param("tipoCargaAntt", "CARGA_GERAL").with(empresa))
                .andExpect(jsonPath("$.pisoMinimo").value(8599.44))
                .andExpect(jsonPath("$.eixosConsiderados").value(2));

        // O mapa é uma chamada externa: não pode segurar conexão do banco.
        assertThat(emTransacao).isNotEmpty().containsOnly(false);
    }

    @Test
    @DisplayName("Prévia de CEP que o mapa não acha: as cidades vêm, sem distância nem piso")
    void previaSemMapa() throws Exception {
        mvc.perform(previaDe(empresaId).param("tipoCargaAntt", "CARGA_GERAL").with(empresa))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entrega.cidade").value("Belém"))
                .andExpect(jsonPath("$.distanciaKm").doesNotExist())
                .andExpect(jsonPath("$.pisoMinimo").doesNotExist());
    }

    @Test
    @DisplayName("Prévia: só quem publica por aquela empresa, e com CEP inteiro")
    void previaFechada() throws Exception {
        mvc.perform(previaDe(empresaId).param("tipoCargaAntt", "CARGA_GERAL"))
                .andExpect(status().isUnauthorized());
        mvc.perform(previaDe(UUID.randomUUID().toString()).param("tipoCargaAntt", "CARGA_GERAL").with(empresa))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/fretes/empresa/{id}/previa", empresaId).with(empresa)
                        .param("coletaCep", "7800").param("entregaCep", "66010-000").param("tipoCargaAntt", "CARGA_GERAL"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros.coletaCep").exists());
    }

    private static MockHttpServletRequestBuilder previaDe(String empresaId) {
        return get("/api/fretes/empresa/{id}/previa", empresaId)
                .param("coletaCep", "78005-000").param("entregaCep", "66010-000");
    }

    @Test
    @DisplayName("Proposta abaixo do piso do caminhão do motorista não chega à empresa")
    void propostaAbaixoDoPiso() throws Exception {
        String freteId = JsonPath.read(mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content(frete("null", "CARGA_GERAL")
                                .replace("\"valor\": null", "\"valorACombinar\": true")))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
        String motoristaId = JsonPath.read(mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cpf": "41827365080", "nome": "Motorista Piso", "email": "piso@motorista.com",
                                 "senha": "senhaForte1", "telefone": "65988887777", "tipoVeiculo": "CAMINHAO",
                                 "placa": "PIS0A11"}"""))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor motorista = Login.como(mvc, "piso@motorista.com");
        String carreta = JsonPath.read(mvc.perform(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"placa": "PIS0A12", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "CARRETA",
                                 "carroceria": "SIDER", "numeroEixos": 6, "rastreador": true}"""))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");

        // Carga geral, 6 eixos: 2000 × 7,5347 + 671,93 = 15.741,33.
        String proposta = """
                {"veiculoId": "%s", "valor": %s, "adiantamentoPercentual": 0, "prazoEntrega": "2099-03-14"}""";
        mvc.perform(post("/api/fretes/{id}/propostas", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(proposta.formatted(carreta, "15741.32")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("6 eixos")));
        mvc.perform(post("/api/fretes/{id}/propostas", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(proposta.formatted(carreta, "15741.33")))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("Com 5 fretes parecidos a ~R$ 10/km, um de R$ 50/km é marcado como suspeito")
    void fretao() throws Exception {
        for (int i = 0; i < 5; i++) {
            mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                            .contentType(MediaType.APPLICATION_JSON).content(frete("20000.00", "NEOGRANEL")))
                    .andExpect(jsonPath("$.preco.acimaDaMedia").value(false));
        }
        mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content(frete("100000.00", "NEOGRANEL")))
                .andExpect(jsonPath("$.preco.acimaDaMedia").value(true))
                .andExpect(jsonPath("$.preco.mediaRotaPorKm").exists());
    }

    @Test
    @DisplayName("Só o administrador atualiza a tabela; com a fonte preenchida, o piso deixa de ser exemplo")
    void tabelaEditavel() throws Exception {
        String coeficiente = """
                {"ccd": 2.5, "cc": 200.00, "fonte": "Tabela de teste"}""";
        mvc.perform(put("/api/piso-antt/CONTEINERIZADA/5").with(empresa).contentType(MediaType.APPLICATION_JSON)
                        .content(coeficiente))
                .andExpect(status().isForbidden());

        RequestPostProcessor admin = Login.como(mvc, "admin.preco@fretai.dev", "senhaDoAdmin123");
        mvc.perform(put("/api/piso-antt/CONTEINERIZADA/5").with(admin).contentType(MediaType.APPLICATION_JSON)
                        .content(coeficiente))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exemplo").value(false));

        mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content(frete("9000.00", "CONTEINERIZADA")))
                .andExpect(jsonPath("$.preco.pisoMinimo").value(5200.00))
                .andExpect(jsonPath("$.preco.coeficientesDeExemplo").value(false))
                .andExpect(jsonPath("$.preco.abaixoDoPiso").value(false));
    }

    @Test
    @DisplayName("Calculadora: custo da viagem, piso e margem")
    void calculadora() throws Exception {
        mvc.perform(post("/api/calculadora/frete").with(empresa).contentType(MediaType.APPLICATION_JSON).content("""
                        {"distanciaKm": 1000, "consumoKmPorLitro": 2.5, "precoDieselLitro": 6.00,
                         "pedagio": 300, "outrosCustos": 100, "tipoCargaAntt": "CARGA_GERAL", "numeroEixos": 2,
                         "valorOferecido": 3000}"""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.custo.combustivel").value(2400.00))
                .andExpect(jsonPath("$.custo.total").value(2800.00))
                .andExpect(jsonPath("$.margem").value(200.00))
                // Carga geral, 2 eixos: 1000 × 4,0738 + 451,84 = 4.525,64. R$ 3.000 fica abaixo.
                .andExpect(jsonPath("$.piso.valor").value(4525.64))
                .andExpect(jsonPath("$.piso.fonte").value("Portaria SUROC nº 22/2026, Tabela A"))
                .andExpect(jsonPath("$.abaixoDoPiso").value(true));

        // 12 tipos × 7 configurações de eixos, menos as 6 células vazias da portaria.
        mvc.perform(get("/api/piso-antt").with(empresa))
                .andExpect(jsonPath("$.length()").value(78));
    }

    @Test
    @DisplayName("Configuração de eixos sem coeficiente na portaria: sem piso")
    void semCoeficiente() throws Exception {
        mvc.perform(get("/api/piso-antt/CONTEINERIZADA/2").with(empresa))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Norma vigente: qualquer um consulta; só o administrador registra diesel e norma nova")
    void norma() throws Exception {
        mvc.perform(get("/api/piso-antt/norma").with(empresa))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.norma").value("Portaria SUROC nº 22/2026, Tabela A"))
                .andExpect(jsonPath("$.vigenteDesde").value("2026-09-30"))
                .andExpect(jsonPath("$.dieselReferencia").value(7.33))
                .andExpect(jsonPath("$.proximaRevisao").value("2027-01-20"));

        String diesel = """
                {"preco": 7.70, "data": "2026-11-28"}""";
        mvc.perform(put("/api/piso-antt/diesel").with(empresa).contentType(MediaType.APPLICATION_JSON)
                        .content(diesel))
                .andExpect(status().isForbidden());

        RequestPostProcessor admin = Login.como(mvc, "admin.preco@fretai.dev", "senhaDoAdmin123");
        // 7,70 ÷ 7,33 − 1 = 5,05%: passou do gatilho.
        mvc.perform(put("/api/piso-antt/diesel").with(admin).contentType(MediaType.APPLICATION_JSON)
                        .content(diesel))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.variacaoDiesel").value(0.0505))
                .andExpect(jsonPath("$.gatilhoDiesel").value(true));

        // Norma nova carregada: o diesel observado antes dela não conta mais.
        mvc.perform(put("/api/piso-antt/norma").with(admin).contentType(MediaType.APPLICATION_JSON).content("""
                        {"norma": "Portaria SUROC nº 22/2026, Tabela A", "vigenteDesde": "2026-09-30",
                         "dieselReferencia": 7.33}"""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dieselObservado").doesNotExist())
                .andExpect(jsonPath("$.gatilhoDiesel").value(false));
    }

    private static String frete(String valor, String tipoCarga) {
        return """
                {"coleta":  {"cep": "78005-000", "latitude": -15.60, "longitude": -56.10},
                 "entrega": {"cep": "66010-000", "latitude": -1.45, "longitude": -48.50},
                 "descricaoCarga": "Carga de teste", "especieCarga": "Grãos", "tipoCargaAntt": "%s",
                 "pesoKg": 30000, "valor": %s, "dataColeta": "2099-03-10", "veiculosAceitos": ["CARRETA", "BITREM"]}
                """.formatted(tipoCarga, valor);
    }
}

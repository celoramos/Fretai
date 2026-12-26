package br.com.fretai;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.auth.domain.CorreioSenha;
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
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@SpringBootTest(properties = "fretai.email.exigir-confirmacao=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("E-mail do cadastro: confirmado pelo link antes do primeiro frete")
class EmailConfirmadoIntegrationTest {

    private static final String LINK_INVALIDO = "Este link não vale mais. Entre na conta e peça outro.";

    @Autowired private MockMvc mvc;
    @Autowired private JdbcTemplate jdbc;

    @MockitoBean private CorreioSenha correio;
    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;

    @BeforeEach
    void preparar() {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("50"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                i.getArgument(0), "Carta Certa Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
    }

    @Test
    @DisplayName("O cadastro manda o link; sem abrir, entra mas não pede frete; aberto, pede")
    void cliente() throws Exception {
        String clienteId = cadastrarCliente("35241707220", "ivo.carta@email.com");
        RequestPostProcessor cliente = Login.como(mvc, "ivo.carta@email.com");
        eu(cliente).andExpect(jsonPath("$.emailConfirmado").value(false)).andExpect(jsonPath("$.temSenha").value(true));
        naoConfirmou(pedirFrete(clienteId, cliente));

        String token = token("ivo.carta@email.com");
        confirmar(token).andExpect(status().isNoContent());

        eu(cliente).andExpect(jsonPath("$.emailConfirmado").value(true));
        pedirFrete(clienteId, cliente).andExpect(status().isCreated());
        // Quem volta ao e-mail e toca de novo não pode ler que o link não vale: a conta está confirmada.
        confirmar(token).andExpect(status().isNoContent());
        confirmar("inventado").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(LINK_INVALIDO));
    }

    @Test
    @DisplayName("Empresa não publica e motorista não propõe, não aceita e não fecha sem confirmar")
    void empresaEMotorista() throws Exception {
        String empresaId = id(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cnpj": "41526380000180", "tipo": "EMBARCADOR", "telefone": "7133330012",
                 "responsavel": {"cpf": "35241707301", "nome": "Quem Publica", "email": "carta@empresa.com",
                                 "senha": "senhaForte1", "telefone": "11999997777"}}"""));
        RequestPostProcessor empresa = Login.como(mvc, "carta@empresa.com");
        naoConfirmou(publicar(empresaId, empresa));
        confirmar(token("carta@empresa.com")).andExpect(status().isNoContent());
        String freteId = JsonPath.read(publicar(empresaId, empresa).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");

        String motoristaId = id(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "35241707492", "nome": "Zeca Carta", "email": "zeca.carta@email.com", "senha": "senhaForte1",
                 "telefone": "71988887703", "tipoVeiculo": "CAMINHAO", "placa": "CRT1A11"}"""));
        RequestPostProcessor motorista = Login.como(mvc, "zeca.carta@email.com");
        String veiculoId = id(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"placa": "CRT2B22", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "TRUCK",
                         "carroceria": "BAU", "numeroEixos": 3, "capacidadeKg": 10000, "rastreador": false}"""));

        naoConfirmou(propor(freteId, motorista, """
                {"veiculoId": "%s", "valor": 9000.00, "adiantamentoPercentual": 40}""".formatted(veiculoId)));
        naoConfirmou(mvc.perform(post("/api/fretes/{id}/aceite", freteId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"motoristaId\": \"%s\", \"veiculoId\": \"%s\"}".formatted(motoristaId, veiculoId))));
        // A empresa pode chamar quem ainda não confirmou; quem fecha é que precisa ter confirmado.
        String chamada = JsonPath.read(propor(freteId, empresa, """
                {"motoristaId": "%s", "valor": 8500.00, "adiantamentoPercentual": 40}""".formatted(motoristaId))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        naoConfirmou(aceitar(chamada, motorista, veiculoId));

        confirmar(token("zeca.carta@email.com")).andExpect(status().isNoContent());
        aceitar(chamada, motorista, veiculoId).andExpect(status().isOk());
    }

    @Test
    @DisplayName("Pedir de novo troca o link; o vencido não confirma; depois de confirmado não sai outro")
    void outroLink() throws Exception {
        cadastrarCliente("35241707573", "outro.link@email.com");
        RequestPostProcessor cliente = Login.como(mvc, "outro.link@email.com");
        String primeiro = token("outro.link@email.com");

        pedirLink(cliente).andExpect(status().isNoContent());
        String segundo = token("outro.link@email.com");
        assertTrue(!primeiro.equals(segundo));
        confirmar(primeiro).andExpect(status().isUnprocessableContent());

        UUID dono = jdbc.queryForObject("SELECT id FROM usuario WHERE email = ?", UUID.class, "outro.link@email.com");
        jdbc.update("UPDATE token_senha SET expira_em = ? WHERE usuario_id = ?",
                Timestamp.from(Instant.now().minus(1, ChronoUnit.MINUTES)), dono);
        confirmar(segundo).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(LINK_INVALIDO));

        pedirLink(cliente).andExpect(status().isNoContent());
        confirmar(token("outro.link@email.com")).andExpect(status().isNoContent());
        pedirLink(cliente).andExpect(status().isConflict());
        mvc.perform(post("/api/auth/email/link")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Cada link serve para uma coisa: o de confirmar não troca a senha; trocar a senha pelo e-mail já confirma")
    void umLinkNaoServeDeOutro() throws Exception {
        cadastrarCliente("35241707654", "dois.links@email.com");
        String doEmail = token("dois.links@email.com");
        mvc.perform(post("/api/auth/senha/nova").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\": \"%s\", \"senha\": \"outraSenha9\"}".formatted(doEmail)))
                .andExpect(status().isUnprocessableContent());

        mvc.perform(post("/api/auth/senha/link").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\": \"dois.links@email.com\"}")).andExpect(status().isNoContent());
        ArgumentCaptor<String> daSenha = ArgumentCaptor.forClass(String.class);
        verify(correio).enviarLink(eq("dois.links@email.com"), anyString(), daSenha.capture());
        String token = depoisDoToken(daSenha.getValue());
        confirmar(token).andExpect(status().isUnprocessableContent());
        mvc.perform(post("/api/auth/senha/nova").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\": \"%s\", \"senha\": \"outraSenha9\"}".formatted(token)))
                .andExpect(status().isNoContent());

        eu(Login.como(mvc, "dois.links@email.com", "outraSenha9"))
                .andExpect(jsonPath("$.emailConfirmado").value(true));
    }

    // ---------- auxiliares ----------

    private static void naoConfirmou(ResultActions resposta) throws Exception {
        resposta.andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Confirme o seu e-mail"));
    }

    private ResultActions eu(RequestPostProcessor quem) throws Exception {
        return mvc.perform(get("/api/auth/eu").with(quem)).andExpect(status().isOk());
    }

    private ResultActions pedirLink(RequestPostProcessor quem) throws Exception {
        return mvc.perform(post("/api/auth/email/link").with(quem));
    }

    private ResultActions confirmar(String token) throws Exception {
        return mvc.perform(post("/api/auth/email/confirmacao").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\": \"%s\"}".formatted(token)));
    }

    /** O do último e-mail que saiu para este endereço. */
    private String token(String email) {
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(correio, atLeastOnce()).enviarConfirmacao(eq(email), anyString(), link.capture());
        assertTrue(link.getValue().contains("/confirmar-email?token="), link.getValue());
        return depoisDoToken(link.getValue());
    }

    private static String depoisDoToken(String link) {
        return link.substring(link.indexOf("token=") + "token=".length());
    }

    private String cadastrarCliente(String cpf, String email) throws Exception {
        return id(post("/api/clientes").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "%s", "nome": "Ivo Carta", "email": "%s", "senha": "senhaForte1", "telefone": "71988887704"}"""
                .formatted(cpf, email)));
    }

    private ResultActions pedirFrete(String clienteId, RequestPostProcessor cliente) throws Exception {
        return mvc.perform(post("/api/fretes").with(cliente).contentType(MediaType.APPLICATION_JSON).content("""
                {"clienteId": "%s", "coleta": {"cep": "01001-000", "numero": "100"},
                 "entrega": {"cep": "01310-100", "numero": "1000"}, "nomeDestinatario": "Ana Pereira",
                 "telefoneDestinatario": "21977776666", "descricaoCarga": "Caixas", "pesoKg": 300, "valor": 250.00,
                 "categoriaVeiculo": "UTILITARIO", "tipoCarga": "CAIXAS", "dataColeta": "2099-03-10"}"""
                .formatted(clienteId)));
    }

    private ResultActions publicar(String empresaId, RequestPostProcessor empresa) throws Exception {
        return mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                         "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                         "pesoKg": 5000, "valorACombinar": true, "dataColeta": "2099-03-10"}"""));
    }

    private ResultActions propor(String freteId, RequestPostProcessor quem, String corpo) throws Exception {
        return mvc.perform(post("/api/fretes/{id}/propostas", freteId).with(quem)
                .contentType(MediaType.APPLICATION_JSON).content(corpo));
    }

    private ResultActions aceitar(String propostaId, RequestPostProcessor quem, String veiculoId) throws Exception {
        return mvc.perform(post("/api/propostas/{id}/aceite", propostaId).with(quem)
                .contentType(MediaType.APPLICATION_JSON).content("{\"veiculoId\": \"%s\"}".formatted(veiculoId)));
    }

    private String id(RequestBuilder pedido) throws Exception {
        return JsonPath.read(mvc.perform(pedido).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }
}

package br.com.fretai;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@SpringBootTest(properties = {
        "fretai.admin.email=admin.empresas@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=35241706330", "fretai.empresa.exigir-aprovacao=true"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Empresa nova: o administrador confere antes do primeiro frete")
class AprovacaoEmpresaIntegrationTest {

    private record Conta(String id, String cnpj, String telefone, RequestPostProcessor login) {
    }

    @Autowired private MockMvc mvc;

    @MockitoBean private Notificador notificador;
    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;

    private RequestPostProcessor admin;

    @BeforeEach
    void preparar() throws Exception {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("50"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                i.getArgument(0), "Cimento Novo Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
        admin = Login.como(mvc, "admin.empresas@fretai.dev", "senhaDoAdmin123");
    }

    @Test
    @DisplayName("Em análise não publica; aprovada, é avisada e publica")
    void aprovada() throws Exception {
        Conta nova = cadastrar("41526375000177", "35241706410", "7133330001");
        mvc.perform(get("/api/empresas/{id}", nova.id()).with(nova.login()))
                .andExpect(jsonPath("$.situacao").value("EM_ANALISE"));
        publicar(nova).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Cadastro em análise"));

        String fila = fila();
        assertEquals(List.of("Cimento Novo Ltda"), daFila(fila, nova, "razaoSocial"));
        assertEquals(List.of("Quem Cadastrou"), daFila(fila, nova, "responsavel.nome"));
        assertEquals(List.of("***.417.064-**"), daFila(fila, nova, "responsavel.cpfMascarado"));
        assertFalse(fila.contains("35241706410"));

        aprovar(nova).andExpect(status().isOk()).andExpect(jsonPath("$.situacao").value("APROVADA"));

        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.EMPRESA_APROVADA
                && m.telefone().equals(nova.telefone())));
        assertEquals(List.of(), daFila(fila(), nova, "id"));
        publicar(nova).andExpect(status().isCreated());
        aprovar(nova).andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Recusada lê o motivo, continua sem publicar e pode pedir outra análise")
    void recusada() throws Exception {
        Conta nova = cadastrar("41526376000111", "35241706500", "7133330002");

        recusar(nova, " ").andExpect(status().isBadRequest());
        recusar(nova, "O e-mail não é da empresa.").andExpect(status().isOk())
                .andExpect(jsonPath("$.situacao").value("RECUSADA"));

        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.EMPRESA_RECUSADA
                && m.telefone().equals(nova.telefone())
                && m.parametros().equals(List.of("O e-mail não é da empresa."))));
        mvc.perform(get("/api/empresas/{id}", nova.id()).with(nova.login()))
                .andExpect(jsonPath("$.motivoRecusa").value("O e-mail não é da empresa."));
        publicar(nova).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Cadastro não aprovado"));

        pedirAnalise(nova, nova).andExpect(status().isOk())
                .andExpect(jsonPath("$.situacao").value("EM_ANALISE"))
                .andExpect(jsonPath("$.motivoRecusa").doesNotExist());
        assertEquals(List.of(nova.id()), daFila(fila(), nova, "id"));
        pedirAnalise(nova, nova).andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Só o administrador vê a fila e decide; outra empresa não pede análise no lugar dela")
    void soOAdministradorDecide() throws Exception {
        Conta nova = cadastrar("41526377000166", "35241706682", "7133330003");
        Conta outra = cadastrar("41526378000100", "35241706763", "7133330004");

        mvc.perform(get("/api/empresas/pendentes").with(nova.login())).andExpect(status().isForbidden());
        mvc.perform(post("/api/empresas/{id}/aprovacao", nova.id()).with(nova.login()))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/empresas/{id}/recusa", outra.id()).with(nova.login())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Concorrente.\"}"))
                .andExpect(status().isForbidden());
        pedirAnalise(nova, outra).andExpect(status().isForbidden());

        mvc.perform(get("/api/empresas/pendentes").with(admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id", hasItem(nova.id())))
                .andExpect(jsonPath("$[*].id", hasItem(outra.id())));
        mvc.perform(delete("/api/empresas/{id}", outra.id()).with(outra.login()))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/empresas/pendentes").with(admin))
                .andExpect(jsonPath("$[*].id", not(hasItem(outra.id()))));
    }

    // ---------- auxiliares ----------

    private Conta cadastrar(String cnpj, String cpf, String telefone) throws Exception {
        String email = cnpj + "@empresa.com";
        String corpo = mvc.perform(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                        {"cnpj": "%s", "tipo": "EMBARCADOR", "telefone": "%s",
                         "responsavel": {"cpf": "%s", "nome": "Quem Cadastrou", "email": "%s",
                                         "senha": "senhaForte1", "telefone": "11999997777"}}"""
                        .formatted(cnpj, telefone, cpf, email)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return new Conta(JsonPath.read(corpo, "$.id"), cnpj, telefone, Login.como(mvc, email));
    }

    private ResultActions publicar(Conta conta) throws Exception {
        return mvc.perform(post("/api/fretes/empresa/{id}", conta.id()).with(conta.login())
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                         "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                         "pesoKg": 5000, "valorACombinar": true, "dataColeta": "2099-03-10"}"""));
    }

    private ResultActions aprovar(Conta conta) throws Exception {
        return mvc.perform(post("/api/empresas/{id}/aprovacao", conta.id()).with(admin));
    }

    private ResultActions recusar(Conta conta, String motivo) throws Exception {
        return mvc.perform(post("/api/empresas/{id}/recusa", conta.id()).with(admin)
                .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"%s\"}".formatted(motivo)));
    }

    private ResultActions pedirAnalise(Conta quem, Conta deQual) throws Exception {
        return mvc.perform(post("/api/empresas/{id}/analise", deQual.id()).with(quem.login()));
    }

    private String fila() throws Exception {
        return mvc.perform(get("/api/empresas/pendentes").with(admin))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private static List<String> daFila(String fila, Conta conta, String campo) {
        return JsonPath.read(fila, "$[?(@.id == '%s')].%s".formatted(conta.id(), campo));
    }
}

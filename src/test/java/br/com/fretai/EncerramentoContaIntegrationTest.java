package br.com.fretai;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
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
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** A parte do dinheiro (estadia por pagar, Pix a caminho) está no {@link EstadiaPagamentoIntegrationTest}. */
@SpringBootTest(properties = {
        "fretai.admin.email=admin.encerra@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=35241706844"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Fechar a conta: quem quiser, com a senha e sem nada em aberto")
class EncerramentoContaIntegrationTest {

    @Autowired private MockMvc mvc;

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
                i.getArgument(0), "Vou Embora Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
    }

    @Test
    @DisplayName("Pessoa física: a senha errada não fecha, o frete em aberto segura, e cancelado ele a conta fecha")
    void cliente() throws Exception {
        String clienteId = id(post("/api/clientes").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "35241707069", "nome": "Lia de Saída", "email": "lia.saida@email.com",
                 "senha": "senhaForte1", "telefone": "71988887701"}"""));
        RequestPostProcessor cliente = Login.como(mvc, "lia.saida@email.com");
        String freteId = id(post("/api/fretes").with(cliente).contentType(MediaType.APPLICATION_JSON).content("""
                {"clienteId": "%s", "coleta": {"cep": "01001-000", "numero": "100"},
                 "entrega": {"cep": "01310-100", "numero": "1000"}, "nomeDestinatario": "Ana Pereira",
                 "telefoneDestinatario": "21977776666", "descricaoCarga": "Caixas", "pesoKg": 300, "valor": 250.00,
                 "categoriaVeiculo": "UTILITARIO", "tipoCarga": "CAIXAS", "dataColeta": "2099-03-10"}"""
                .formatted(clienteId)));

        encerrar(cliente, "outraSenha9").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("A senha não confere."));
        encerrar(cliente, "senhaForte1").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Conta com pendência"))
                .andExpect(jsonPath("$.detail").value("Você tem um frete em aberto, São Paulo → São Paulo. "
                        + "Espere terminar ou cancele, e aí feche a conta."));
        mvc.perform(get("/api/auth/eu").with(cliente)).andExpect(status().isOk());

        cancelar(freteId, cliente);
        encerrar(cliente, "senhaForte1").andExpect(status().isNoContent());

        foraDoAr(cliente, "lia.saida@email.com");
    }

    @Test
    @DisplayName("Empresa: fecha a empresa junto, e quem a representa não entra mais")
    void empresa() throws Exception {
        String empresaId = id(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cnpj": "41526379000155", "tipo": "EMBARCADOR", "telefone": "7133330011",
                 "responsavel": {"cpf": "35241706925", "nome": "Quem Sai", "email": "sai@empresa.com",
                                 "senha": "senhaForte1", "telefone": "11999997777"}}"""));
        RequestPostProcessor empresa = Login.como(mvc, "sai@empresa.com");
        String freteId = id(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                         "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                         "pesoKg": 5000, "valorACombinar": true, "dataColeta": "2099-03-10"}"""));

        encerrar(empresa, "senhaForte1").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Conta com pendência"));
        cancelar(freteId, empresa);
        encerrar(empresa, "senhaForte1").andExpect(status().isNoContent());

        foraDoAr(empresa, "sai@empresa.com");
        mvc.perform(get("/api/empresas/{id}", empresaId).with(admin())).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("A conta alheia só o administrador desativa, e ele não fecha a própria por aqui")
    void motoristaEAdministrador() throws Exception {
        String motoristaId = id(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "35241707140", "nome": "Beto de Saída", "email": "beto.saida@email.com",
                 "senha": "senhaForte1", "telefone": "71988887702", "tipoVeiculo": "UTILITARIO", "placa": "SAI7A77"}"""));
        RequestPostProcessor motorista = Login.como(mvc, "beto.saida@email.com");

        // Sem a senha não há atalho: a rota de desativar é do administrador.
        mvc.perform(delete("/api/motoristas/{id}", motoristaId).with(motorista)).andExpect(status().isForbidden());
        encerrar(admin(), "senhaDoAdmin123").andExpect(status().isForbidden());

        encerrar(motorista, "senhaForte1").andExpect(status().isNoContent());
        foraDoAr(motorista, "beto.saida@email.com");
        mvc.perform(get("/api/motoristas/{id}", motoristaId).with(admin())).andExpect(status().isNotFound());
    }

    // ---------- auxiliares ----------

    private RequestPostProcessor admin() throws Exception {
        return Login.como(mvc, "admin.encerra@fretai.dev", "senhaDoAdmin123");
    }

    private ResultActions encerrar(RequestPostProcessor quem, String senha) throws Exception {
        return mvc.perform(post("/api/conta/encerramento").with(quem).contentType(MediaType.APPLICATION_JSON)
                .content("{\"senhaAtual\": \"%s\"}".formatted(senha)));
    }

    /** A sessão que estava aberta cai na hora, e a senha certa não abre outra. */
    private void foraDoAr(RequestPostProcessor sessao, String email) throws Exception {
        mvc.perform(get("/api/auth/eu").with(sessao)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"%s\", \"senha\": \"senhaForte1\"}".formatted(email)))
                .andExpect(status().isUnauthorized());
    }

    private void cancelar(String freteId, RequestPostProcessor quem) throws Exception {
        mvc.perform(post("/api/fretes/{id}/cancelamento", freteId).with(quem).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\": \"Vou fechar a conta\"}")).andExpect(status().isOk());
    }

    private String id(RequestBuilder pedido) throws Exception {
        return JsonPath.read(mvc.perform(pedido).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }
}

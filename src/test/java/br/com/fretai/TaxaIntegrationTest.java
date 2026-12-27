package br.com.fretai;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
import br.com.fretai.pagamento.application.PagamentoService;
import br.com.fretai.pagamento.infra.FakeGatewayPagamento;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.support.Login;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "fretai.taxa.empresa-percentual=3", "fretai.taxa.pessoa-fisica-percentual=15",
        "fretai.admin.email=admin.taxa@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=93310040011"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Taxa do Fretaí: somada no Pix de quem contrata, sem tirar nada do motorista")
class TaxaIntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 9, 9};
    private static final String TEL_EMPRESA = "1133336611";
    private static final String TEL_MOTORISTA = "71981116612";

    @Autowired private MockMvc mvc;
    @Autowired private FakeGatewayPagamento psp;
    @Autowired private PagamentoService pagamentoService;

    @MockitoBean private Notificador notificador;
    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;

    private static RequestPostProcessor admin;
    private static RequestPostProcessor empresa;
    private static RequestPostProcessor cliente;
    private static RequestPostProcessor motorista;
    private static String empresaId;
    private static String clienteId;
    private static String motoristaId;
    private static String veiculoId;

    @BeforeEach
    void preparar() throws Exception {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("50"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                i.getArgument(0), "Paga Taxa Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
        if (admin != null) {
            return;
        }
        admin = Login.como(mvc, "admin.taxa@fretai.dev", "senhaDoAdmin123");
        empresaId = id(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cnpj": "33100427000110", "tipo": "EMBARCADOR", "telefone": "%s",
                 "responsavel": {"cpf": "93310053776", "nome": "Responsável", "email": "taxa@empresa.com",
                                 "senha": "senhaForte1", "telefone": "11999996611"}}""".formatted(TEL_EMPRESA)));
        empresa = Login.como(mvc, "taxa@empresa.com");
        clienteId = id(post("/api/clientes").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "93310067483", "nome": "Bia da Mudança", "email": "taxa.cliente@email.com",
                 "senha": "senhaForte1", "telefone": "71988886611"}"""));
        cliente = Login.como(mvc, "taxa.cliente@email.com");
        motoristaId = id(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "93310081125", "nome": "Téo do Baú", "email": "taxa@email.com", "senha": "senhaForte1",
                 "telefone": "%s", "tipoVeiculo": "CAMINHAO", "placa": "TAX1A11"}""".formatted(TEL_MOTORISTA)));
        motorista = Login.como(mvc, "taxa@email.com");
        veiculoId = id(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"placa": "TAX2B22", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "TRUCK",
                         "carroceria": "BAU", "numeroEixos": 3, "rastreador": false}"""));
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chavePix\": \"taxa@email.com\", \"senhaAtual\": \"senhaForte1\"}"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Quem vai contratar sabe a taxa antes de publicar; o motorista não paga nenhuma")
    void taxaDeQuemEstaLogado() throws Exception {
        mvc.perform(get("/api/taxa").with(empresa)).andExpect(jsonPath("$.percentual").value(3));
        mvc.perform(get("/api/taxa").with(cliente)).andExpect(jsonPath("$.percentual").value(15));
        mvc.perform(get("/api/taxa").with(motorista)).andExpect(jsonPath("$.percentual").value(0));
        mvc.perform(get("/api/taxa")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Empresa: o Pix é o frete mais 3%, só vale pago inteiro, e o motorista recebe o combinado")
    void freteDeEmpresa() throws Exception {
        String freteId = publicar(40);
        mvc.perform(get("/api/fretes/{id}", freteId).with(empresa)).andExpect(jsonPath("$.taxaPercentual").value(3));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.taxaPercentual").isEmpty());
        aceitar(freteId);

        String pagamento = cobrar(freteId, empresa);
        assertThat(JsonPath.<Double>read(pagamento, "$.valorTotal")).isEqualTo(10000.00);
        assertThat(JsonPath.<Double>read(pagamento, "$.taxa")).isEqualTo(300.00);
        assertThat(JsonPath.<Double>read(pagamento, "$.valorCobrado")).isEqualTo(10300.00);
        assertThat(JsonPath.<String>read(pagamento, "$.pixCopiaECola")).as("o que o banco vai cobrar").endsWith("10300.00");

        pagar(pagamento, "10000.00");
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(jsonPath("$.status").value("PENDENTE"));
        pagar(pagamento, "10300.00");
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(jsonPath("$.status").value("RETIDO"));
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.PAGAMENTO_RETIDO
                && m.telefone().equals(TEL_MOTORISTA) && m.parametros().getFirst().equals("R$\u00a010.000,00")));

        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        registrarEntrega(freteId);
        pagamentoService.liberarSaldo(pagamentoId(pagamento));
        assertThat(psp.transferencias().stream().filter(t -> t.descricao().contains(freteId))
                .map(t -> t.valor().toPlainString())).containsExactly("4000.00", "6000.00");
    }

    @Test
    @DisplayName("Pessoa física: a taxa é a dela, 15% sobre o que combinou")
    void freteDePessoaFisica() throws Exception {
        String freteId = id(post("/api/fretes").with(cliente).contentType(MediaType.APPLICATION_JSON).content("""
                {"clienteId": "%s", "coleta": {"cep": "01001-000", "numero": "100"},
                 "entrega": {"cep": "01310-100", "numero": "1000"}, "nomeDestinatario": "Ana Pereira",
                 "telefoneDestinatario": "21977776666", "descricaoCarga": "Caixas", "pesoKg": 300, "valor": 250.00,
                 "categoriaVeiculo": "CAMINHAO", "tipoCarga": "CAIXAS", "dataColeta": "2099-03-10"}""".formatted(clienteId)));
        aceitar(freteId);

        String pagamento = cobrar(freteId, cliente);

        assertThat(JsonPath.<Double>read(pagamento, "$.taxa")).isEqualTo(37.50);
        assertThat(JsonPath.<Double>read(pagamento, "$.valorCobrado")).isEqualTo(287.50);
    }

    @Test
    @DisplayName("Contestação que devolve tudo devolve a taxa também, e isso fica escrito para as duas partes")
    void devolveATaxaComOFrete() throws Exception {
        String freteId = publicar(0);
        aceitar(freteId);
        String pagamento = cobrar(freteId, empresa);
        pagar(pagamento, "10300.00");
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        registrarEntrega(freteId);
        mvc.perform(post("/api/fretes/{id}/canhoto/contestacao", freteId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"A carga não chegou\"}"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/fretes/{id}/canhoto/resolucao", freteId).with(admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"resolucao\": \"CONTESTACAO_PROCEDENTE\", \"valorMotorista\": 0, \"observacao\": \"Nada chegou\"}"))
                .andExpect(status().isOk());
        pagamentoService.devolverAoContratante(pagamentoId(pagamento));

        assertThat(psp.devolucoes(JsonPath.read(pagamento, "$.cobrancaId")).stream().map(d -> d.valor().toPlainString()))
                .containsExactly("10300.00");
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(jsonPath("$.valorDevolucao").value(10300.00));
        mvc.perform(get("/api/fretes/{id}/eventos", freteId).with(empresa)).andExpect(jsonPath("$[-1:].observacao").value(
                "Contestação procedente. Do saldo, R$\u00a00,00 para o motorista e R$\u00a010.000,00 de volta para quem contratou."
                        + " A taxa do Fretaí, de R$\u00a0300,00, também volta."));
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.CONTESTACAO_DECIDIDA
                && m.telefone().equals(TEL_EMPRESA) && m.parametros().getLast().equals("R$\u00a010.300,00")));
    }

    // ---------- auxiliares ----------

    private String publicar(int adiantamento) throws Exception {
        return id(post("/api/fretes/empresa/{id}", empresaId).with(empresa).contentType(MediaType.APPLICATION_JSON).content("""
                {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                 "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL", "pesoKg": 5000,
                 "valor": 10000.00, "adiantamentoPercentual": %d, "dataColeta": "2099-03-10"}""".formatted(adiantamento)));
    }

    /** Pelo valor do anúncio, sem negociar. */
    private void aceitar(String freteId) throws Exception {
        mvc.perform(post("/api/fretes/{id}/aceite", freteId).with(motorista).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motoristaId\": \"%s\", \"veiculoId\": \"%s\"}".formatted(motoristaId, veiculoId)))
                .andExpect(status().isOk());
    }

    private String cobrar(String freteId, RequestPostProcessor quem) throws Exception {
        return mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(quem))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
    }

    private void pagar(String pagamento, String valor) throws Exception {
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"idEvento": "evt-%s", "tipo": "PAGAMENTO_CONFIRMADO", "cobrancaId": "%s", "valor": %s}"""
                        .formatted(UUID.randomUUID(), JsonPath.read(pagamento, "$.cobrancaId"), valor)))
                .andExpect(status().isOk());
    }

    private void registrarEntrega(String freteId) throws Exception {
        mvc.perform(multipart("/api/fretes/{id}/canhoto", freteId)
                        .file(new MockMultipartFile("foto", "foto.png", "image/png", PNG))
                        .file(new MockMultipartFile("assinatura", "assinatura.png", "image/png", PNG))
                        .param("nomeRecebedor", "Joana Recebedora")
                        .param("latitude", "-23.5505").param("longitude", "-46.6333").with(motorista))
                .andExpect(status().isCreated());
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
    }

    private static UUID pagamentoId(String pagamento) {
        return UUID.fromString(JsonPath.read(pagamento, "$.id"));
    }

    private String id(RequestBuilder pedido) throws Exception {
        return JsonPath.read(mvc.perform(pedido).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }
}

package br.com.fretai;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.frete.application.OcorrenciaService;
import br.com.fretai.frete.application.dto.ResolverOcorrenciaRequest;
import br.com.fretai.pagamento.application.PagamentoService;
import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import br.com.fretai.pagamento.domain.WebhookRecebidoRepository;
import br.com.fretai.pagamento.infra.FakeGatewayPagamento;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.support.Login;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.*;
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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Pagamento com garantia: cobrança, webhook idempotente, adiantamento, saldo e estorno")
class PagamentoIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private FakeGatewayPagamento psp;
    @Autowired private PagamentoService pagamentoService;
    @Autowired private OcorrenciaService ocorrenciaService;
    @Autowired private WebhookRecebidoRepository webhooks;
    @Autowired private PagamentoRepository pagamentos;
    @Autowired private JdbcTemplate jdbc;

    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 9, 9};

    private static RequestPostProcessor empresa;
    private static RequestPostProcessor motorista;
    private static String empresaId;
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
                i.getArgument(0), "Pagadora Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
        if (empresa != null) {
            return;
        }
        empresaId = JsonPath.read(mvc.perform(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                        {"cnpj": "70012221321476", "tipo": "EMBARCADOR", "telefone": "1133334444",
                         "responsavel": {"cpf": "28370370446", "nome": "Responsável", "email": "paga@empresa.com",
                                         "senha": "senhaForte1", "telefone": "11999998888"}}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        empresa = Login.como(mvc, "paga@empresa.com");
        motoristaId = JsonPath.read(mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                        {"cpf": "29135802545", "nome": "Recebedor", "email": "recebe@email.com", "senha": "senhaForte1",
                         "telefone": "11988887777", "tipoVeiculo": "CAMINHAO", "placa": "PAG1A11"}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        motorista = Login.como(mvc, "recebe@email.com");
        veiculoId = JsonPath.read(mvc.perform(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"placa": "PAG2B22", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "TRUCK", "carroceria": "BAU",
                                 "numeroEixos": 3, "rastreador": false}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
    }

    @Test
    @DisplayName("Fluxo feliz: Pix retido, adiantamento na saída, saldo depois do canhoto, frete PAGO")
    void fluxoFeliz() throws Exception {
        String freteId = freteAceitoCom40PorCento();

        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"chavePix\": \"recebe@email.com\", \"senhaAtual\": \"senhaForte1\"}"))
                .andExpect(jsonPath("$.temChavePix").value(true));

        String cobranca = JsonPath.read(mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDENTE"))
                .andExpect(jsonPath("$.valorAdiantamento").value(4000.00))
                .andExpect(jsonPath("$.valorSaldo").value(6000.00))
                .andExpect(jsonPath("$.pixCopiaECola").exists())
                .andReturn().getResponse().getContentAsString(), "$.id");
        mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa)).andExpect(status().isConflict());
        String cobrancaId = cobrancaDoPsp(freteId);
        // O pagamento guarda de que PSP veio: é o que impede a produção de subir com dinheiro de teste no banco.
        assertTrue(pagamentos.existsByGatewayNot("asaas"));
        assertFalse(pagamentos.existsByGatewayNot("fake"));

        // Webhook sem token: 401 e nada muda.
        mvc.perform(post("/api/webhooks/pagamentos").contentType(MediaType.APPLICATION_JSON)
                        .content(webhook("evt-sem-token", cobrancaId)))
                .andExpect(status().isUnauthorized());

        String idEvento = "evt-" + UUID.randomUUID();
        for (int i = 0; i < 3; i++) { // o PSP reenvia; só o primeiro tem efeito
            mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                            .contentType(MediaType.APPLICATION_JSON).content(webhook(idEvento, cobrancaId)))
                    .andExpect(status().isOk());
        }
        assertTrue(webhooks.existsById(idEvento));
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("RETIDO"))
                .andExpect(jsonPath("$.pixCopiaECola").doesNotExist());

        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"));
        assertTrue(psp.transferencias().stream().anyMatch(t -> t.valor().compareTo(new BigDecimal("4000.00")) == 0
                && t.chavePix().equals("recebe@email.com")));

        // No banco, o CPF e a chave Pix estão cifrados; para o app e para o PSP, em claro.
        for (String sql : List.of("SELECT cpf FROM usuario WHERE id = ?", "SELECT chave_pix FROM motorista WHERE id = ?",
                "SELECT chave_pix_destino FROM pagamento WHERE motorista_id = ? AND chave_pix_destino IS NOT NULL LIMIT 1")) {
            String guardado = jdbc.queryForObject(sql, String.class, UUID.fromString(motoristaId));
            assertTrue(guardado.startsWith("v1:"), sql);
        }

        // Com o dinheiro retido, a entrega só se confirma pelo canhoto: concluir sem ele deixaria o saldo preso.
        mvc.perform(post("/api/fretes/{id}/conclusao", freteId).with(motorista))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value(
                        "Este frete tem pagamento com garantia: confirme a entrega pelo canhoto digital, que libera o saldo."));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("EM_TRANSITO"));

        // Estadia: só o motorista marca a chegada, pelo GPS; o caminhão sem capacidade cadastrada conta pelo peso.
        String aqui = "{\"latitude\":-23.5505,\"longitude\":-46.6333}";
        mvc.perform(post("/api/fretes/{id}/chegada", freteId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content(aqui))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/fretes/{id}/chegada", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/fretes/{id}/chegada", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(aqui))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estadia.coleta").doesNotExist())
                .andExpect(jsonPath("$.estadia.entrega.chegada").exists())
                .andExpect(jsonPath("$.estadia.entrega.saida").doesNotExist())
                .andExpect(jsonPath("$.estadia.entrega.horasCobradas").value(0))
                .andExpect(jsonPath("$.estadia.franquiaHoras").value(5))
                .andExpect(jsonPath("$.estadia.valorToneladaHora").value(2.5))
                .andExpect(jsonPath("$.estadia.baseCapacidade").value("PESO_DA_CARGA"));

        mvc.perform(multipart("/api/fretes/{id}/canhoto", freteId)
                        .file(new MockMultipartFile("foto", "foto.png", "image/png", PNG))
                        .file(new MockMultipartFile("assinatura", "assinatura.png", "image/png", PNG))
                        .param("nomeRecebedor", "Joana Recebedora")
                        .param("latitude", "-23.5505").param("longitude", "-46.6333").with(motorista))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/fretes/{id}", freteId).with(empresa))
                .andExpect(jsonPath("$.estadia.entrega.saida").exists());
        // O canhoto agendou o saldo para depois da janela de contestação; aqui ela já venceu.
        assertFalse(pagamentoService.liberarSaldo(UUID.fromString(cobranca)), "antes da janela o saldo não sai");
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));

        // Ocorrência: com ela aberta, o saldo fica guardado mesmo com a janela vencida.
        String quebra = "{\"tipo\":\"DIVERGENCIA_NA_ENTREGA\",\"descricao\":\"Faltaram duas caixas.\"}";
        String ocorrencia = JsonPath.read(mvc.perform(post("/api/fretes/{id}/ocorrencias", freteId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content(quebra))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.rotulo").value("Divergência na entrega"))
                .andExpect(jsonPath("$.abertaPor").value("EMPRESA"))
                .andReturn().getResponse().getContentAsString(), "$.id");
        mvc.perform(post("/api/fretes/{id}/ocorrencias", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(quebra))
                .andExpect(status().isUnprocessableEntity());
        mvc.perform(post("/api/fretes/{id}/ocorrencias", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"tipo\":\"QUEBRA\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/fretes/{id}/ocorrencias", freteId).with(motorista))
                .andExpect(jsonPath("$[0].descricao").value("Faltaram duas caixas."))
                .andExpect(jsonPath("$[0].contato").doesNotExist());
        mvc.perform(get("/api/ocorrencias").with(motorista)).andExpect(status().isForbidden());
        assertFalse(pagamentoService.liberarSaldo(UUID.fromString(cobranca)), "com ocorrência aberta o saldo não sai");

        ocorrenciaService.resolver(UUID.fromString(ocorrencia), new ResolverOcorrenciaRequest(
                "Caixas achadas no depósito; entrega completa."), new UsuarioLogado(UUID.randomUUID(), Papel.ADMIN, null));
        mvc.perform(get("/api/fretes/{id}/eventos", freteId).with(empresa))
                .andExpect(jsonPath("$[?(@.observacao =~ /Ocorrência resolvida.*/)]").exists());
        assertTrue(pagamentoService.liberarSaldo(UUID.fromString(cobranca)));

        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(jsonPath("$.status").value("LIBERADO"));
        mvc.perform(get("/api/fretes/{id}", freteId).with(empresa))
                .andExpect(jsonPath("$.status").value("PAGO"))
                .andExpect(jsonPath("$.pagoEm").exists());

        // Comprovante de renda: as duas parcelas deste frete entram no mês em que caíram.
        String mes = java.time.YearMonth.now(java.time.ZoneId.of("America/Sao_Paulo")).toString();
        String pedido = "{\"de\": \"" + mes + "\", \"ate\": \"" + mes + "\"}";
        mvc.perform(post("/api/motoristas/{id}/comprovantes-renda", motoristaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content(pedido))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/motoristas/{id}/comprovantes-renda", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"de\": \"" + mes + "\", \"ate\": \"2099-01\"}"))
                .andExpect(status().isBadRequest());
        String comprovante = mvc.perform(post("/api/motoristas/{id}/comprovantes-renda", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content(pedido))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.cpf").value("291.358.025-45"))
                .andExpect(jsonPath("$.meses.length()").value(1))
                .andExpect(jsonPath("$.linhas[?(@.freteId == '%s')].valor".formatted(freteId),
                        containsInAnyOrder(4000.0, 6000.0)))
                .andReturn().getResponse().getContentAsString();
        String codigo = JsonPath.read(comprovante, "$.codigo");
        Double total = JsonPath.read(comprovante, "$.total");
        // O banco confere sem login, digitando o código como estiver no papel.
        mvc.perform(get("/api/comprovantes-renda/{codigo}", codigo.toLowerCase().replace("-", " ")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cpfMascarado").value("***.358.025-**"))
                .andExpect(jsonPath("$.total").value(total))
                .andExpect(jsonPath("$.linhas").doesNotExist());
        mvc.perform(get("/api/comprovantes-renda/{codigo}", "AAAA-BBBB-CCCC")).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Sem chave Pix do motorista não há cobrança: não haveria para onde mandar o dinheiro")
    void semChavePix() throws Exception {
        String outro = JsonPath.read(mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                        {"cpf": "29901234662", "nome": "Sem Pix", "email": "sempix@email.com", "senha": "senhaForte1",
                         "telefone": "11988887777", "tipoVeiculo": "CAMINHAO", "placa": "PAG3C33"}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor semPix = Login.como(mvc, "sempix@email.com");
        String caminhao = JsonPath.read(mvc.perform(post("/api/motoristas/{id}/veiculos", outro).with(semPix)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"placa": "PAG4D44", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "TRUCK", "carroceria": "BAU",
                                 "numeroEixos": 3, "rastreador": false}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        String freteId = JsonPath.read(mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                                 "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                                 "pesoKg": 5000, "valor": 3000.00, "dataColeta": "2099-03-10"}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        mvc.perform(post("/api/fretes/{id}/aceite", freteId).with(semPix).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motoristaId\": \"%s\", \"veiculoId\": \"%s\"}".formatted(outro, caminhao)))
                .andExpect(status().isOk());

        mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    @DisplayName("Trocar a chave Pix pede a senha atual")
    void trocarChavePedeSenha() throws Exception {
        // Antes: a sessão bastava, e um token roubado mudava para onde ia o pagamento.
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"chavePix\": \"sem.senha@email.com\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("A senha não confere."));
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chavePix\": \"senha.errada@email.com\", \"senhaAtual\": \"chute1234\"}"))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    @DisplayName("Trocar a chave depois da cobrança não desvia o dinheiro deste frete")
    void trocaDeChaveDepoisDaCobrancaNaoDesvia() throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chavePix\": \"original.p0c@email.com\", \"senhaAtual\": \"senhaForte1\"}"))
                .andExpect(status().isOk());
        String freteId = freteAceitoCom40PorCento();
        mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa)).andExpect(status().isCreated());
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                .contentType(MediaType.APPLICATION_JSON).content(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId))));

        // Antes: a transferência lia a chave na hora de pagar, e a chave trocada levava o adiantamento.
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chavePix\": \"desvio.p0c@email.com\", \"senhaAtual\": \"senhaForte1\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());

        assertTrue(psp.transferencias().stream().anyMatch(t -> t.chavePix().equals("original.p0c@email.com")));
        assertFalse(psp.transferencias().stream().anyMatch(t -> t.chavePix().equals("desvio.p0c@email.com")));
    }

    @Test
    @DisplayName("Cancelado depois de pago e antes da saída: o PSP devolve o valor")
    void estorno() throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("{\"chavePix\": \"+5511988887777\", \"senhaAtual\": \"senhaForte1\"}"));
        String freteId = freteAceitoCom40PorCento();
        mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa)).andExpect(status().isCreated());
        String cobrancaId = cobrancaDoPsp(freteId);
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                .contentType(MediaType.APPLICATION_JSON).content(webhook("evt-" + UUID.randomUUID(), cobrancaId)));

        mvc.perform(post("/api/fretes/{id}/cancelamento", freteId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Carga não ficou pronta\"}"))
                .andExpect(status().isOk());

        assertTrue(psp.foiEstornada(cobrancaId));
        // Quem pagou precisa ver que o dinheiro voltou, e quando.
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ESTORNADO"))
                .andExpect(jsonPath("$.pagoEm").isNotEmpty())
                .andExpect(jsonPath("$.estornadoEm").isNotEmpty())
                .andExpect(jsonPath("$.pixCopiaECola").doesNotExist());
    }

    @Test
    @DisplayName("Cancelado sem ninguém pagar: a cobrança some, porque não há dinheiro a mostrar")
    void cobrancaCanceladaSemPagamento() throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("{\"chavePix\": \"+5511988887777\", \"senhaAtual\": \"senhaForte1\"}"));
        String freteId = freteAceitoCom40PorCento();
        mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa)).andExpect(status().isCreated());

        mvc.perform(post("/api/fretes/{id}/cancelamento", freteId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Carga não ficou pronta\"}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa)).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("PSP fora do ar no cancelamento: o frete cancela mesmo assim e o job devolve o valor depois")
    void estornoQueFalhouETentadoDeNovo() throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("{\"chavePix\": \"+5511988887777\", \"senhaAtual\": \"senhaForte1\"}"));
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = UUID.fromString(JsonPath.read(mvc.perform(post("/api/fretes/{id}/pagamento", freteId)
                .with(empresa)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
        String cobrancaId = cobrancaDoPsp(freteId);
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                .contentType(MediaType.APPLICATION_JSON).content(webhook("evt-" + UUID.randomUUID(), cobrancaId)));
        assertFalse(pagamentoService.estornosPendentes().contains(pagamentoId), "frete aceito não tem o que devolver");

        psp.foraDoAr(true);
        try {
            mvc.perform(post("/api/fretes/{id}/cancelamento", freteId).with(empresa)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Carga não ficou pronta\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("CANCELADO"));
            // O dinheiro continua retido: sem nova tentativa, ficaria assim para sempre.
            assertFalse(psp.foiEstornada(cobrancaId));
            mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                    .andExpect(jsonPath("$.status").value("RETIDO"));
            assertTrue(pagamentoService.estornosPendentes().contains(pagamentoId));

            // O job roda com o PSP ainda fora: nada muda, e o erro não se perde.
            assertThrows(RuntimeException.class, () -> pagamentoService.retentarEstorno(pagamentoId));
            assertTrue(pagamentoService.estornosPendentes().contains(pagamentoId));
        } finally {
            psp.foraDoAr(false);
        }

        pagamentoService.retentarEstorno(pagamentoId);

        assertTrue(psp.foiEstornada(cobrancaId));
        assertFalse(pagamentoService.estornosPendentes().contains(pagamentoId));
        // Quem pagou precisa ver que o dinheiro voltou, e quando.
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ESTORNADO"))
                .andExpect(jsonPath("$.pagoEm").isNotEmpty())
                .andExpect(jsonPath("$.estornadoEm").isNotEmpty())
                .andExpect(jsonPath("$.pixCopiaECola").doesNotExist());
    }

    @Test
    @DisplayName("Pix que cai depois do cancelamento, com a cobrança ainda aberta no PSP, é devolvido")
    void pixPagoDepoisDoCancelamento() throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("{\"chavePix\": \"+5511988887777\", \"senhaAtual\": \"senhaForte1\"}"));
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = UUID.fromString(JsonPath.read(mvc.perform(post("/api/fretes/{id}/pagamento", freteId)
                .with(empresa)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
        String cobrancaId = cobrancaDoPsp(freteId);

        psp.foraDoAr(true);
        try {
            // A cobrança não pôde ser cancelada no PSP: o QR Code continua valendo.
            mvc.perform(post("/api/fretes/{id}/cancelamento", freteId).with(empresa)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Desistência\"}"))
                    .andExpect(status().isOk());
        } finally {
            psp.foraDoAr(false);
        }
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                        .contentType(MediaType.APPLICATION_JSON).content(webhook("evt-" + UUID.randomUUID(), cobrancaId)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(jsonPath("$.status").value("RETIDO"));

        pagamentoService.estornosPendentes().forEach(pagamentoService::retentarEstorno);

        assertTrue(psp.foiEstornada(cobrancaId));
        assertFalse(pagamentoService.estornosPendentes().contains(pagamentoId));
    }

    @Test
    @DisplayName("PSP fora do ar na saída: a carga sai mesmo assim e o job manda o adiantamento depois")
    void adiantamentoQueFalhouETentadoDeNovo() throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("{\"chavePix\": \"recebe@email.com\", \"senhaAtual\": \"senhaForte1\"}"));
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = UUID.fromString(JsonPath.read(mvc.perform(post("/api/fretes/{id}/pagamento", freteId)
                .with(empresa)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                .contentType(MediaType.APPLICATION_JSON)
                .content(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId))));

        psp.foraDoAr(true);
        try {
            mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        } finally {
            psp.foraDoAr(false);
        }
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("RETIDO"));
        assertTrue(pagamentoService.adiantamentosPendentes().contains(pagamentoId));
        passarOTempo(pagamentoId);

        pagamentoService.retentarAdiantamento(pagamentoId);

        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"));
        assertFalse(pagamentoService.adiantamentosPendentes().contains(pagamentoId));
    }

    @Test
    @DisplayName("Dinheiro devolvido pelo PSP depois do adiantamento: o saldo não sai mais")
    void estornoFeitoNoPspSeguraOSaldo() throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"chavePix\": \"29135802545\", \"senhaAtual\": \"senhaForte1\"}")).andExpect(status().isOk());
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = UUID.fromString(JsonPath.read(mvc.perform(post("/api/fretes/{id}/pagamento", freteId)
                .with(empresa)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
        String cobrancaId = cobrancaDoPsp(freteId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaId));
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        assertTrue(pagamentoService.saldosProntos().contains(pagamentoId));

        receber(webhook("evt-" + UUID.randomUUID(), GatewayPagamento.TipoNotificacao.PAGAMENTO_ESTORNADO, cobrancaId));

        assertFalse(pagamentoService.saldosProntos().contains(pagamentoId));
        assertFalse(pagamentoService.liberarSaldo(pagamentoId));
        // O aviso de pago que chega atrasado não pede ao PSP outro estorno.
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaId));
        assertFalse(psp.foiEstornada(cobrancaId));
    }

    @Test
    @DisplayName("Pix pago só depois do canhoto: o saldo sai sozinho quando o dinheiro chega")
    void pixPagoDepoisDoCanhoto() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = cobrar(freteId);
        String cobrancaId = cobrancaDoPsp(freteId);
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        entregarComCanhoto(freteId);
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        assertFalse(pagamentoService.liberarSaldo(pagamentoId), "sem o Pix não há o que liberar");

        receber(webhook("evt-" + UUID.randomUUID(), cobrancaId));

        rodarJob(pagamentoId);
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("LIBERADO"));
    }

    @Test
    @DisplayName("PSP fora do ar da saída ao canhoto: a data do saldo não se perde")
    void pspForaDoArNoCanhoto() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = cobrar(freteId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId)));
        psp.foraDoAr(true);
        try {
            mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
            entregarComCanhoto(freteId);
            mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                    .andExpect(jsonPath("$.status").value("RETIDO"))
                    .andExpect(jsonPath("$.saldoLiberavelApos").exists());
        } finally {
            psp.foraDoAr(false);
        }
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));

        rodarJob(pagamentoId);
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("LIBERADO"));
    }

    @Test
    @DisplayName("Contestação que não consegue segurar o saldo é recusada, em vez de valer só no papel")
    void contestacaoDepoisDoSaldoLiberadoERecusada() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = cobrar(freteId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId)));
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        entregarComCanhoto(freteId);
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));

        contestar(freteId).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("O saldo já foi liberado; a contestação chegou tarde."));

        mvc.perform(get("/api/fretes/{id}/canhoto", freteId).with(empresa))
                .andExpect(jsonPath("$.contestado").value(false));
    }

    @Test
    @DisplayName("Se o bloqueio do saldo falha, a contestação falha junto: entrega contestada nunca é paga")
    void contestacaoNaoValeSemOBloqueio() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = cobrar(freteId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId)));
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        entregarComCanhoto(freteId);
        String chave = jdbc.queryForObject("SELECT chave_pix_destino FROM pagamento WHERE id = ?", String.class, pagamentoId);
        // Um pagamento que não dá para ler: o bloqueio falha como falharia com o banco fora do ar.
        jdbc.update("UPDATE pagamento SET chave_pix_destino = 'v1:ilegivel' WHERE id = ?", pagamentoId);
        try {
            contestar(freteId).andExpect(status().is5xxServerError());
        } finally {
            jdbc.update("UPDATE pagamento SET chave_pix_destino = ? WHERE id = ?", chave, pagamentoId);
        }

        // Quem contestou viu o erro e tenta de novo: agora as duas coisas valem.
        contestar(freteId).andExpect(status().isOk());
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        assertFalse(pagamentoService.liberarSaldo(pagamentoId));
    }

    @Test
    @DisplayName("Pix menor que o combinado não garante o frete")
    void pixMenorNaoGaranteOFrete() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        cobrar(freteId);

        receber(webhookComValor(cobrancaDoPsp(freteId), "9999.99"));

        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("PENDENTE"));
    }

    @Test
    @DisplayName("Pix acima do combinado (pago com juros, por exemplo) garante o frete")
    void pixMaiorGaranteOFrete() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        cobrar(freteId);

        receber(webhookComValor(cobrancaDoPsp(freteId), "10010.00"));

        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("RETIDO"));
    }

    @Test
    @DisplayName("Dois cliques ao mesmo tempo geram uma cobrança só")
    void doisCliquesUmaCobranca() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        psp.demorar(Duration.ofMillis(400));
        try (ExecutorService cliques = Executors.newFixedThreadPool(2)) {
            Callable<Integer> clique = () -> mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa))
                    .andReturn().getResponse().getStatus();
            List<Integer> respostas = new ArrayList<>();
            for (Future<Integer> resposta : cliques.invokeAll(List.of(clique, clique))) {
                respostas.add(resposta.get());
            }
            assertThat(respostas).containsExactlyInAnyOrder(201, 409);
        } finally {
            psp.demorar(Duration.ZERO);
        }
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM pagamento WHERE frete_id = ?", Integer.class,
                UUID.fromString(freteId)));
    }

    @Test
    @DisplayName("Resposta do PSP perdida na saída: o adiantamento não vai duas vezes")
    void respostaPerdidaNoAdiantamento() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = cobrar(freteId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId)));
        psp.perderAResposta();
        try {
            mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        } finally {
            psp.depoisDeTransferir(() -> {});
        }
        passarOTempo(pagamentoId);

        pagamentoService.retentarAdiantamento(pagamentoId);

        assertEquals(List.of(new BigDecimal("4000.00")), pixEnviados(freteId));
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"));
    }

    @Test
    @DisplayName("Resposta do PSP perdida no saldo: o saldo não vai duas vezes, e o frete fecha como PAGO")
    void respostaPerdidaNoSaldo() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        psp.perderAResposta();
        try {
            assertThrows(RuntimeException.class, () -> pagamentoService.liberarSaldo(pagamentoId));
        } finally {
            psp.depoisDeTransferir(() -> {});
        }

        assertTrue(pagamentoService.saldosProntos().contains(pagamentoId), "o job volta a olhar para ele");
        assertFalse(pagamentoService.liberarSaldo(pagamentoId), "o envio ainda pode estar no meio do caminho");
        passarOTempo(pagamentoId);
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));

        assertEquals(List.of(new BigDecimal("4000.00"), new BigDecimal("6000.00")), pixEnviados(freteId));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
    }

    @Test
    @DisplayName("O banco recusa a gravação depois de o Pix sair: o saldo não vai duas vezes")
    void gravacaoQueFalhaDepoisDoPix() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        // Com o Pix já enviado, o frete muda para um estado que não aceita o pagamento: a gravação falha.
        psp.depoisDeTransferir(() -> jdbc.update("UPDATE frete SET status = 'EM_TRANSITO' WHERE id = ?",
                UUID.fromString(freteId)));
        try {
            assertThrows(RuntimeException.class, () -> pagamentoService.liberarSaldo(pagamentoId));
        } finally {
            psp.depoisDeTransferir(() -> {});
            jdbc.update("UPDATE frete SET status = 'ENTREGUE' WHERE id = ?", UUID.fromString(freteId));
        }
        passarOTempo(pagamentoId);

        assertTrue(pagamentoService.liberarSaldo(pagamentoId));

        assertEquals(List.of(new BigDecimal("4000.00"), new BigDecimal("6000.00")), pixEnviados(freteId));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
    }

    @Test
    @DisplayName("Contestar com o Pix do saldo a caminho é recusado: não há mais o que segurar")
    void contestacaoComOSaldoACaminho() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        psp.perderAResposta();
        try {
            assertThrows(RuntimeException.class, () -> pagamentoService.liberarSaldo(pagamentoId));
        } finally {
            psp.depoisDeTransferir(() -> {});
        }

        contestar(freteId).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("O saldo já está sendo transferido; a contestação chegou tarde."));
    }

    @Test
    @DisplayName("Adiantamento de 100%: não há saldo a transferir, e o frete fecha como PAGO")
    void saldoZeroNaoVaiAoPsp() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = cobrar(freteId);
        jdbc.update("UPDATE pagamento SET valor_adiantamento = valor_total, valor_saldo = 0 WHERE id = ?", pagamentoId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId)));
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        entregarComCanhoto(freteId);
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));

        assertTrue(pagamentoService.liberarSaldo(pagamentoId));

        assertEquals(List.of(new BigDecimal("10000.00")), pixEnviados(freteId));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
    }

    @Test
    @DisplayName("Dois processos no mesmo saldo: enquanto um espera o PSP, o outro não manda nada")
    void doisProcessosNoMesmoSaldo() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        AtomicReference<Boolean> segundo = new AtomicReference<>();
        psp.depoisDeTransferir(() -> {
            psp.depoisDeTransferir(() -> {});
            segundo.set(pagamentoService.liberarSaldo(pagamentoId));
        });

        assertTrue(pagamentoService.liberarSaldo(pagamentoId));

        assertEquals(false, segundo.get());
        assertEquals(List.of(new BigDecimal("4000.00"), new BigDecimal("6000.00")), pixEnviados(freteId));
    }

    @Test
    @DisplayName("Consulta demorada ao PSP: se outro processo assumiu o envio nesse meio-tempo, este não manda")
    void envioAssumidoDuranteAConsulta() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        psp.foraDoAr(true);
        try {
            assertThrows(RuntimeException.class, () -> pagamentoService.liberarSaldo(pagamentoId));
        } finally {
            psp.foraDoAr(false);
        }
        passarOTempo(pagamentoId);
        AtomicReference<Boolean> segundo = new AtomicReference<>();
        psp.depoisDeBuscar(() -> {
            psp.depoisDeBuscar(() -> {});
            passarOTempo(pagamentoId);
            segundo.set(pagamentoService.liberarSaldo(pagamentoId));
        });

        assertFalse(pagamentoService.liberarSaldo(pagamentoId));

        assertEquals(true, segundo.get());
        assertEquals(List.of(new BigDecimal("4000.00"), new BigDecimal("6000.00")), pixEnviados(freteId));
    }

    @Test
    @DisplayName("Ocorrência aberta com o envio em dúvida: o Pix que não saiu não sai mais; o que saiu é registrado")
    void ocorrenciaComOEnvioEmDuvida() throws Exception {
        String naoSaiu = freteAceitoCom40PorCento();
        UUID semPix = entregueComSaldoPronto(naoSaiu);
        psp.foraDoAr(true);
        try {
            assertThrows(RuntimeException.class, () -> pagamentoService.liberarSaldo(semPix));
        } finally {
            psp.foraDoAr(false);
        }
        abrirOcorrencia(naoSaiu);
        passarOTempo(semPix);
        assertFalse(pagamentoService.liberarSaldo(semPix));
        assertEquals(List.of(new BigDecimal("4000.00")), pixEnviados(naoSaiu));

        String saiu = freteAceitoCom40PorCento();
        UUID comPix = entregueComSaldoPronto(saiu);
        psp.perderAResposta();
        try {
            assertThrows(RuntimeException.class, () -> pagamentoService.liberarSaldo(comPix));
        } finally {
            psp.depoisDeTransferir(() -> {});
        }
        abrirOcorrencia(saiu);
        passarOTempo(comPix);
        assertTrue(pagamentoService.liberarSaldo(comPix));
        assertEquals(List.of(new BigDecimal("4000.00"), new BigDecimal("6000.00")), pixEnviados(saiu));
    }

    @Test
    @DisplayName("O PSP devolve a cobrança com o adiantamento a caminho: o Pix que saiu fica registrado")
    void estornoComOAdiantamentoACaminho() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = cobrar(freteId);
        String cobrancaId = cobrancaDoPsp(freteId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaId));
        // Noutra thread, como chega de verdade: nesta, o webhook entraria na transação da saída, que já terminou.
        psp.depoisDeTransferir(() -> CompletableFuture.runAsync(() -> {
            try {
                receber(webhook("evt-" + UUID.randomUUID(), GatewayPagamento.TipoNotificacao.PAGAMENTO_ESTORNADO, cobrancaId));
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }).join());
        try {
            mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        } finally {
            psp.depoisDeTransferir(() -> {});
        }

        assertEquals("ESTORNADO", jdbc.queryForObject("SELECT status FROM pagamento WHERE id = ?", String.class, pagamentoId));
        assertThat(jdbc.queryForObject("SELECT transferencia_id FROM repasse WHERE pagamento_id = ?", String.class, pagamentoId))
                .startsWith("fake_trf_");
    }

    @Test
    @DisplayName("Pix do saldo que falha depois de aceito: o frete deixa de estar PAGO e o saldo vai de novo")
    void saldoQueFalhouVaiDeNovo() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));

        receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", ultimoPix(pagamentoId)));

        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("ENTREGUE"))
                .andExpect(jsonPath("$.pagoEm").value(nullValue()));
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"))
                .andExpect(jsonPath("$.saldoLiberadoEm").value(nullValue()));
        // O motivo que o banco deu pode ter dado pessoal: fica no repasse e no log, não na trilha que todos veem.
        mvc.perform(get("/api/fretes/{id}/eventos", freteId).with(empresa))
                .andExpect(jsonPath("$[-1:].para").value("ENTREGUE"))
                .andExpect(jsonPath("$[-1:].observacao").value("O Pix do saldo não foi concluído; será enviado de novo."));

        assertTrue(pagamentoService.saldosProntos().contains(pagamentoId));
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));
        assertEquals(List.of(new BigDecimal("4000.00"), new BigDecimal("6000.00"), new BigDecimal("6000.00")),
                pixEnviados(freteId));
        assertEquals(3, psp.transferencias().stream().filter(t -> t.descricao().contains(freteId))
                .map(GatewayPagamento.Transferencia::referencia).distinct().count(), "cada Pix tem a sua referência");
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
    }

    @Test
    @DisplayName("Pix do adiantamento que falha depois de aceito: volta para RETIDO e vai de novo")
    void adiantamentoQueFalhouVaiDeNovo() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = cobrar(freteId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId)));
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());

        receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", ultimoPix(pagamentoId)));

        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("RETIDO"))
                .andExpect(jsonPath("$.adiantamentoLiberadoEm").value(nullValue()));
        assertTrue(pagamentoService.adiantamentosPendentes().contains(pagamentoId));
        pagamentoService.retentarAdiantamento(pagamentoId);
        assertEquals(List.of(new BigDecimal("4000.00"), new BigDecimal("4000.00")), pixEnviados(freteId));
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(motorista))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"));
    }

    @Test
    @DisplayName("Depois de três Pix que falharam, para de tentar: alguém precisa olhar")
    void tresFalhasParam() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        for (int tentativa = 1; tentativa <= 3; tentativa++) {
            assertTrue(pagamentoService.liberarSaldo(pagamentoId), "tentativa " + tentativa);
            receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", ultimoPix(pagamentoId)));
        }

        assertFalse(pagamentoService.liberarSaldo(pagamentoId));

        assertEquals(4, pixEnviados(freteId).size(), "o adiantamento e as três tentativas do saldo");
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("ENTREGUE"));
    }

    @Test
    @DisplayName("Pix que o PSP recusa na hora (chave que não existe) conta como falha, com o motivo, e também para na terceira")
    void recusaNaHoraContaComoFalha() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        psp.recusarNaHora("Chave Pix não encontrada");
        try {
            for (int rodada = 1; rodada <= 4; rodada++) {
                assertFalse(pagamentoService.liberarSaldo(pagamentoId), "rodada " + rodada);
            }
        } finally {
            psp.recusarNaHora(null);
        }

        assertEquals(List.of("FALHOU: Chave Pix não encontrada", "FALHOU: Chave Pix não encontrada",
                "FALHOU: Chave Pix não encontrada"), jdbc.queryForList("""
                SELECT status || ': ' || motivo_falha FROM repasse WHERE pagamento_id = ? AND parcela = 'SALDO'""",
                String.class, pagamentoId));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("ENTREGUE"));
    }

    @Test
    @DisplayName("Aviso de falha atrasado ou repetido não desfaz o Pix que chegou")
    void falhaAtrasadaNaoDesfaz() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));
        Pix primeiro = ultimoPix(pagamentoId);
        receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", primeiro));
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));
        Pix segundo = ultimoPix(pagamentoId);

        receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", primeiro));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));

        receber(avisoDeTransferencia("TRANSFERENCIA_CONCLUIDA", segundo));
        receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", segundo));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
        assertEquals(3, pixEnviados(freteId).size());
    }

    @Test
    @DisplayName("Resposta perdida, mas o PSP avisa que o Pix chegou: o frete fecha sem esperar o job")
    void avisoResolveARespostaPerdida() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        saldoComRespostaPerdida(pagamentoId);

        // O repasse ainda não tem o id do PSP: quem liga os dois é a referência.
        receber(avisoDeTransferencia("TRANSFERENCIA_CONCLUIDA", new Pix(ultimoPix(pagamentoId).referencia(), "fake_trf_x" + freteId)));

        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
        assertFalse(pagamentoService.liberarSaldo(pagamentoId));
        assertEquals(2, pixEnviados(freteId).size());
    }

    @Test
    @DisplayName("Resposta perdida, e o PSP avisa que o Pix falhou: o próximo vai com outra referência")
    void avisoDeFalhaDepoisDaRespostaPerdida() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        saldoComRespostaPerdida(pagamentoId);

        receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", new Pix(ultimoPix(pagamentoId).referencia(), "fake_trf_y" + freteId)));

        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("ENTREGUE"));
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));
        assertEquals(3, pixEnviados(freteId).size());
    }

    @Test
    @DisplayName("Resposta perdida, e a consulta ao PSP mostra que o Pix falhou: o próximo vai com outra referência")
    void consultaMostraQueFalhou() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        saldoComRespostaPerdida(pagamentoId);
        psp.recusar(ultimoPix(pagamentoId).referencia());
        passarOTempo(pagamentoId);

        assertFalse(pagamentoService.liberarSaldo(pagamentoId));
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("ENTREGUE"));

        assertTrue(pagamentoService.liberarSaldo(pagamentoId));
        assertEquals(3, pixEnviados(freteId).size());
        mvc.perform(get("/api/fretes/{id}", freteId).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
    }

    @Test
    @DisplayName("O motivo da falha fica gravado no repasse")
    void motivoDaFalhaFicaNoRepasse() throws Exception {
        String freteId = freteAceitoCom40PorCento();
        UUID pagamentoId = entregueComSaldoPronto(freteId);
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));
        Pix pix = ultimoPix(pagamentoId);

        receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", pix));

        assertEquals("Conta de Fulano encerrada", jdbc.queryForObject("SELECT motivo_falha FROM repasse WHERE id = ?",
                String.class, UUID.fromString(pix.referencia())));
    }

    @Test
    @DisplayName("Transferência que não é do Fretaí (feita no painel do PSP) é ignorada")
    void transferenciaDesconhecida() throws Exception {
        receber(avisoDeTransferencia("TRANSFERENCIA_FALHOU", new Pix("nota fiscal 123", "tra_de_fora")));
        receber(avisoDeTransferencia("TRANSFERENCIA_CONCLUIDA", new Pix(UUID.randomUUID().toString(), "tra_de_fora")));
    }

    // ---------- auxiliares ----------

    /** Um Pix como o PSP o conhece: a nossa referência e o id dele. */
    private record Pix(String referencia, String id) {
    }

    private Pix ultimoPix(UUID pagamentoId) {
        return jdbc.queryForObject("""
                SELECT id, transferencia_id FROM repasse WHERE pagamento_id = ? ORDER BY criado_em DESC LIMIT 1""",
                (linha, n) -> new Pix(linha.getString(1), linha.getString(2)), pagamentoId);
    }

    private static String avisoDeTransferencia(String tipo, Pix pix) {
        return """
                {"idEvento": "evt-%s", "tipo": "%s", "transferenciaId": "%s", "referencia": "%s",
                 "motivo": "Conta de Fulano encerrada"}""".formatted(UUID.randomUUID(), tipo, pix.id(), pix.referencia());
    }

    private void saldoComRespostaPerdida(UUID pagamentoId) {
        psp.perderAResposta();
        try {
            assertThrows(RuntimeException.class, () -> pagamentoService.liberarSaldo(pagamentoId));
        } finally {
            psp.depoisDeTransferir(() -> {});
        }
    }

    /** Mais que os 2 minutos em que um envio sem resposta ainda pode estar no meio do caminho. */
    private void passarOTempo(UUID pagamentoId) {
        jdbc.update("UPDATE repasse SET tentado_em = ? WHERE pagamento_id = ?",
                Timestamp.from(Instant.now().minus(Duration.ofMinutes(3))), pagamentoId);
    }

    /** Os valores que saíram do PSP para este frete, na ordem. */
    private List<BigDecimal> pixEnviados(String freteId) {
        return psp.transferencias().stream().filter(t -> t.descricao().contains(freteId))
                .map(GatewayPagamento.Transferencia::valor).toList();
    }

    /** Pago, na estrada, entregue com canhoto e com a janela de contestação já vencida. */
    private UUID entregueComSaldoPronto(String freteId) throws Exception {
        UUID pagamentoId = cobrar(freteId);
        receber(webhook("evt-" + UUID.randomUUID(), cobrancaDoPsp(freteId)));
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        entregarComCanhoto(freteId);
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        return pagamentoId;
    }

    private void abrirOcorrencia(String freteId) throws Exception {
        mvc.perform(post("/api/fretes/{id}/ocorrencias", freteId).with(empresa).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipo\":\"DIVERGENCIA_NA_ENTREGA\",\"descricao\":\"Faltaram duas caixas.\"}"))
                .andExpect(status().isCreated());
    }

    private ResultActions contestar(String freteId) throws Exception {
        return mvc.perform(post("/api/fretes/{id}/canhoto/contestacao", freteId).with(empresa)
                .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Faltaram 2 paletes\"}"));
    }

    private UUID cobrar(String freteId) throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"chavePix\": \"recebe@email.com\", \"senhaAtual\": \"senhaForte1\"}")).andExpect(status().isOk());
        return UUID.fromString(JsonPath.read(mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
    }

    private void entregarComCanhoto(String freteId) throws Exception {
        mvc.perform(multipart("/api/fretes/{id}/canhoto", freteId)
                        .file(new MockMultipartFile("foto", "foto.png", "image/png", PNG))
                        .file(new MockMultipartFile("assinatura", "assinatura.png", "image/png", PNG))
                        .param("nomeRecebedor", "Joana Recebedora")
                        .param("latitude", "-23.5505").param("longitude", "-46.6333").with(motorista))
                .andExpect(status().isCreated());
    }

    /** O mesmo que o LiberacaoSaldoJob faz, só para este pagamento. */
    private void rodarJob(UUID pagamentoId) {
        assertTrue(pagamentoService.adiantamentosPendentes().contains(pagamentoId));
        passarOTempo(pagamentoId);
        pagamentoService.retentarAdiantamento(pagamentoId);
        assertTrue(pagamentoService.saldosProntos().contains(pagamentoId));
        assertTrue(pagamentoService.liberarSaldo(pagamentoId));
    }

    private void receber(String corpo) throws Exception {
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                .contentType(MediaType.APPLICATION_JSON).content(corpo)).andExpect(status().isOk());
    }

    private String freteAceitoCom40PorCento() throws Exception {
        String freteId = JsonPath.read(mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                                 "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                                 "pesoKg": 5000, "valorACombinar": true, "dataColeta": "2099-03-10"}"""))
                .andReturn().getResponse().getContentAsString(), "$.id");
        String propostaId = JsonPath.read(mvc.perform(post("/api/fretes/{id}/propostas", freteId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"veiculoId": "%s", "valor": 10000.00, "adiantamentoPercentual": 40}"""
                                .formatted(veiculoId)))
                .andReturn().getResponse().getContentAsString(), "$.id");
        mvc.perform(post("/api/propostas/{id}/aceite", propostaId).with(empresa)).andExpect(status().isOk());
        return freteId;
    }

    private String cobrancaDoPsp(String freteId) throws Exception {
        return JsonPath.read(mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andReturn().getResponse().getContentAsString(), "$.cobrancaId");
    }

    private static String webhookComValor(String cobrancaId, String valor) {
        return """
                {"idEvento": "evt-%s", "tipo": "PAGAMENTO_CONFIRMADO", "cobrancaId": "%s", "valor": %s}"""
                .formatted(UUID.randomUUID(), cobrancaId, valor);
    }

    private static String webhook(String idEvento, String cobrancaId) {
        return webhook(idEvento, GatewayPagamento.TipoNotificacao.PAGAMENTO_CONFIRMADO, cobrancaId);
    }

    private static String webhook(String idEvento, GatewayPagamento.TipoNotificacao tipo, String cobrancaId) {
        return """
                {"idEvento": "%s", "tipo": "%s", "cobrancaId": "%s"}""".formatted(idEvento, tipo, cobrancaId);
    }
}

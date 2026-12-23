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
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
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
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "fretai.admin.email=admin.divisao@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=91234512033", "fretai.suporte.telefone=71900000002"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Contestação procedente: o admin divide o saldo entre o motorista e quem contratou")
class DivisaoDoSaldoIntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 9, 9};
    private static final String TEL_MOTORISTA = "71981110004";
    private static final String TEL_EMPRESA = "1133335555";
    private static final String TEL_SUPORTE = "71900000002";

    @Autowired private MockMvc mvc;
    @Autowired private FakeGatewayPagamento psp;
    @Autowired private PagamentoService pagamentoService;
    @Autowired private JdbcTemplate jdbc;

    @MockitoBean private Notificador notificador;
    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;

    private static RequestPostProcessor admin;
    private static RequestPostProcessor empresa;
    private static RequestPostProcessor motorista;
    private static String empresaId;
    private static String veiculoId;

    @BeforeEach
    void preparar() throws Exception {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("50"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                i.getArgument(0), "Contestadora Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
        if (admin != null) {
            return;
        }
        admin = Login.como(mvc, "admin.divisao@fretai.dev", "senhaDoAdmin123");
        empresaId = id(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cnpj": "08812399000117", "tipo": "EMBARCADOR", "telefone": "%s",
                 "responsavel": {"cpf": "91234512700", "nome": "Responsável", "email": "divisao@empresa.com",
                                 "senha": "senhaForte1", "telefone": "11999998888"}}""".formatted(TEL_EMPRESA)));
        empresa = Login.como(mvc, "divisao@empresa.com");
        String motoristaId = id(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "91234513439", "nome": "Ivo da Divisão", "email": "divisao@email.com", "senha": "senhaForte1",
                 "telefone": "%s", "tipoVeiculo": "CAMINHAO", "placa": "DIV1A11"}""".formatted(TEL_MOTORISTA)));
        motorista = Login.como(mvc, "divisao@email.com");
        veiculoId = id(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"placa": "DIV2B22", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "TRUCK",
                         "carroceria": "BAU", "numeroEixos": 3, "rastreador": false}"""));
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chavePix\": \"divisao@email.com\", \"senhaAtual\": \"senhaForte1\"}"))
                .andExpect(status().isOk());
    }

    @AfterEach
    void pspDeVolta() {
        psp.recusarNaHora(null);
        psp.foraDoAr(false);
        psp.depoisDeTransferir(() -> {});
    }

    @Test
    @DisplayName("Uma parte do saldo vai para o motorista, o resto volta para quem pagou, e fica na trilha quem decidiu")
    void divideOSaldo() throws Exception {
        Contestado c = contestado(40);

        decidir(c.freteId(), "4500.00").andExpect(status().isOk());

        pagamento(c.freteId()).andExpect(jsonPath("$.valorSaldo").value(4500.00))
                .andExpect(jsonPath("$.valorDevolucao").value(1500.00))
                .andExpect(jsonPath("$.saldoBloqueado").value(false))
                .andExpect(jsonPath("$.devolvidoEm").isEmpty());
        mvc.perform(get("/api/fretes/{id}/eventos", c.freteId()).with(empresa))
                .andExpect(jsonPath("$[-1:].autorPapel").value("ADMIN"))
                .andExpect(jsonPath("$[-1:].observacao").value(
                        "Contestação procedente. Do saldo, R$\u00a04.500,00 para o motorista e R$\u00a01.500,00 de volta para quem contratou."));

        rodarJob(c.pagamentoId());

        assertThat(pixDoMotorista(c.freteId())).containsExactly("4000.00", "4500.00");
        assertThat(devolvidos(c)).containsExactly("1500.00");
        pagamento(c.freteId()).andExpect(jsonPath("$.status").value("LIBERADO"))
                .andExpect(jsonPath("$.devolvidoEm").isNotEmpty());
        mvc.perform(get("/api/fretes/{id}", c.freteId()).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));

        // Rodar de novo não manda nada de novo.
        rodarJob(c.pagamentoId());
        assertThat(devolvidos(c)).hasSize(1);
        assertThat(pixDoMotorista(c.freteId())).hasSize(2);
    }

    @Test
    @DisplayName("As duas partes ficam sabendo da decisão, com os dois valores")
    void avisaAsDuasPartes() throws Exception {
        Contestado c = contestado(40);

        decidir(c.freteId(), "4500").andExpect(status().isOk());

        for (String telefone : List.of(TEL_MOTORISTA, TEL_EMPRESA)) {
            verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.CONTESTACAO_DECIDIDA
                    && m.telefone().equals(telefone)
                    && m.parametros().equals(List.of("São Paulo/SP → São Paulo/SP", "R$\u00a04.500,00", "R$\u00a01.500,00"))));
        }
    }

    @Test
    @DisplayName("Entrega confirmada: o saldo inteiro volta a poder sair, nada é devolvido e as duas partes são avisadas")
    void entregaConfirmada() throws Exception {
        Contestado c = contestado(40);

        resolver(c.freteId(), "{\"resolucao\": \"ENTREGA_CONFIRMADA\"}").andExpect(status().isOk());
        rodarJob(c.pagamentoId());

        assertThat(pixDoMotorista(c.freteId())).containsExactly("4000.00", "6000.00");
        assertThat(devolvidos(c)).isEmpty();
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.CONTESTACAO_DECIDIDA
                && m.telefone().equals(TEL_EMPRESA) && m.parametros().get(1).equals("R$\u00a06.000,00")));
    }

    @Test
    @DisplayName("Valor que não fecha com o saldo é recusado, e a contestação continua em aberto com o saldo parado")
    void valorQueNaoFecha() throws Exception {
        Contestado c = contestado(40);

        decidir(c.freteId(), "6000.01").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("O saldo guardado é de R$\u00a06.000,00: não dá para mandar mais que isso ao motorista."));
        decidir(c.freteId(), "null").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Informe quanto do saldo vai para o motorista."));
        decidir(c.freteId(), "-1").andExpect(status().isBadRequest());
        decidir(c.freteId(), "10.005").andExpect(status().isBadRequest());
        resolver(c.freteId(), "{\"resolucao\": \"ENTREGA_CONFIRMADA\", \"valorMotorista\": 500}")
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Com a entrega confirmada, o saldo inteiro vai para o motorista."));

        mvc.perform(get("/api/canhotos/contestacoes").with(admin))
                .andExpect(jsonPath("$[?(@.freteId == '" + c.freteId() + "')]").isNotEmpty());
        pagamento(c.freteId()).andExpect(jsonPath("$.saldoBloqueado").value(true))
                .andExpect(jsonPath("$.valorSaldo").value(6000.00));
        rodarJob(c.pagamentoId());
        assertThat(devolvidos(c)).isEmpty();
    }

    @Test
    @DisplayName("Nada para o motorista: o saldo volta inteiro, o frete fecha e ele não recebe aviso de Pix de zero")
    void nadaParaOMotorista() throws Exception {
        Contestado c = contestado(40);

        decidir(c.freteId(), "0").andExpect(status().isOk());
        rodarJob(c.pagamentoId());

        assertThat(pixDoMotorista(c.freteId())).as("só o adiantamento").containsExactly("4000.00");
        assertThat(devolvidos(c)).containsExactly("6000.00");
        mvc.perform(get("/api/fretes/{id}", c.freteId()).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
        verify(notificador, never()).enviar(argThat(m -> m.tipo() == TipoNotificacao.SALDO_LIBERADO));
    }

    @Test
    @DisplayName("Tudo para o motorista: não há o que devolver")
    void tudoParaOMotorista() throws Exception {
        Contestado c = contestado(40);

        decidir(c.freteId(), "6000.00").andExpect(status().isOk());
        rodarJob(c.pagamentoId());

        assertThat(pixDoMotorista(c.freteId())).containsExactly("4000.00", "6000.00");
        assertThat(devolvidos(c)).isEmpty();
    }

    @Test
    @DisplayName("Resposta do PSP perdida na devolução: o valor não volta duas vezes")
    void respostaPerdida() throws Exception {
        Contestado c = contestado(40);
        decidir(c.freteId(), "4500").andExpect(status().isOk());
        psp.perderAResposta();
        assertThatThrownBy(() -> pagamentoService.devolverAoContratante(c.pagamentoId()));
        psp.depoisDeTransferir(() -> {});

        passarOTempo(c.pagamentoId());
        pagamentoService.devolverAoContratante(c.pagamentoId());

        assertThat(devolvidos(c)).containsExactly("1500.00");
        pagamento(c.freteId()).andExpect(jsonPath("$.devolvidoEm").isNotEmpty());
    }

    @Test
    @DisplayName("PSP fora do ar: o job devolve quando ele voltar, e o Pix do motorista não espera por isso")
    void pspForaDoAr() throws Exception {
        Contestado c = contestado(40);
        decidir(c.freteId(), "4500").andExpect(status().isOk());
        psp.foraDoAr(true);
        assertThatThrownBy(() -> pagamentoService.devolverAoContratante(c.pagamentoId()));
        psp.foraDoAr(false);
        assertThat(pagamentoService.liberarSaldo(c.pagamentoId())).isTrue();
        assertThat(devolvidos(c)).isEmpty();

        passarOTempo(c.pagamentoId());
        assertThat(pagamentoService.devolucoesPendentes()).contains(c.pagamentoId());
        pagamentoService.devolverAoContratante(c.pagamentoId());

        assertThat(devolvidos(c)).containsExactly("1500.00");
        assertThat(pagamentoService.devolucoesPendentes()).doesNotContain(c.pagamentoId());
    }

    @Test
    @DisplayName("Devolução recusada três vezes entra na fila com quem contratou; o motorista não é incomodado; o reenvio resolve")
    void devolucaoParada() throws Exception {
        Contestado c = contestado(40);
        decidir(c.freteId(), "4500").andExpect(status().isOk());
        psp.recusarNaHora("Saldo insuficiente");
        for (int rodada = 1; rodada <= 4; rodada++) {
            pagamentoService.devolverAoContratante(c.pagamentoId());
        }
        psp.recusarNaHora(null);

        String fila = "$[?(@.freteId == '" + c.freteId() + "')]";
        String corpo = mvc.perform(get("/api/admin/repasses/parados").with(admin)).andExpect(status().isOk())
                .andExpect(jsonPath(fila + ".parcela").value("DEVOLUCAO"))
                .andExpect(jsonPath(fila + ".valor").value(1500.00))
                .andExpect(jsonPath(fila + ".motivo").value("Saldo insuficiente"))
                .andExpect(jsonPath(fila + ".destinatario").value("Contestadora Ltda"))
                .andExpect(jsonPath(fila + ".telefone").value(TEL_EMPRESA))
                .andExpect(jsonPath(fila + ".chaveTrocada").value(false))
                .andReturn().getResponse().getContentAsString();
        verify(notificador, never()).enviar(argThat(m -> m.tipo() == TipoNotificacao.PIX_NAO_CHEGOU));
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.PIX_PARADO
                && m.telefone().equals(TEL_SUPORTE)));

        String repasseId = JsonPath.<List<String>>read(corpo, fila + ".id").getFirst();
        mvc.perform(post("/api/admin/repasses/{id}/reenvio", repasseId).with(admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENVIADO"));

        assertThat(devolvidos(c)).containsExactly("1500.00");
        mvc.perform(get("/api/fretes/{id}/eventos", c.freteId()).with(empresa)).andExpect(jsonPath("$[-1:].observacao")
                .value("Devolução para quem contratou reenviada pelo suporte."));
    }

    @Test
    @DisplayName("O PSP avisa que a devolução não chegou: vai outra, com outra referência; o aviso de que chegou encerra")
    void avisosDoPsp() throws Exception {
        Contestado c = contestado(40);
        decidir(c.freteId(), "4500").andExpect(status().isOk());
        pagamentoService.devolverAoContratante(c.pagamentoId());
        String primeira = psp.devolucoes(c.cobrancaId()).getFirst().referencia();

        avisarDevolucao("DEVOLUCAO_FALHOU", c.cobrancaId(), primeira);
        pagamento(c.freteId()).andExpect(jsonPath("$.devolvidoEm").isEmpty())
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"));

        pagamentoService.devolverAoContratante(c.pagamentoId());
        String segunda = psp.devolucoes(c.cobrancaId()).getLast().referencia();
        assertThat(segunda).isNotEqualTo(primeira);
        avisarDevolucao("DEVOLUCAO_CONCLUIDA", c.cobrancaId(), segunda);

        pagamento(c.freteId()).andExpect(jsonPath("$.devolvidoEm").isNotEmpty());
        assertThat(jdbc.queryForList("SELECT status FROM repasse WHERE pagamento_id = ? AND parcela = 'DEVOLUCAO' ORDER BY tentativa",
                String.class, c.pagamentoId())).containsExactly("FALHOU", "CONCLUIDO");
    }

    @Test
    @DisplayName("Frete sem adiantamento, tudo de volta: o PSP avisa cobrança estornada, e isso é a nossa devolução")
    void devolucaoDoValorInteiro() throws Exception {
        Contestado c = contestado(0);
        decidir(c.freteId(), "0").andExpect(status().isOk());
        pagamentoService.devolverAoContratante(c.pagamentoId());
        assertThat(devolvidos(c)).containsExactly("10000.00");

        webhook("""
                {"idEvento": "evt-%s", "tipo": "PAGAMENTO_ESTORNADO", "cobrancaId": "%s"}"""
                .formatted(UUID.randomUUID(), c.cobrancaId()));
        rodarJob(c.pagamentoId());

        pagamento(c.freteId()).andExpect(jsonPath("$.status").value("LIBERADO"));
        mvc.perform(get("/api/fretes/{id}", c.freteId()).with(motorista)).andExpect(jsonPath("$.status").value("PAGO"));
    }

    @Test
    @DisplayName("Carga que saiu sem o Pix pago: a devolução espera o dinheiro existir")
    void pixAindaNaoPago() throws Exception {
        String freteId = freteAceito(40);
        String pagamento = cobrar(freteId);
        UUID pagamentoId = UUID.fromString(JsonPath.read(pagamento, "$.id"));
        String cobrancaId = JsonPath.read(pagamento, "$.cobrancaId");
        Contestado c = entregarEContestar(freteId, pagamentoId, cobrancaId);
        decidir(freteId, "4500").andExpect(status().isOk());
        rodarJob(pagamentoId);
        pagamentoService.devolverAoContratante(pagamentoId);
        assertThat(devolvidos(c)).isEmpty();

        pagar(cobrancaId);
        rodarJob(pagamentoId);

        assertThat(devolvidos(c)).containsExactly("1500.00");
        assertThat(pixDoMotorista(freteId)).containsExactly("4000.00", "4500.00");
    }

    @Test
    @DisplayName("Cobrança já estornada por fora, no painel do PSP: não vai devolução por cima")
    void estornadaPorFora() throws Exception {
        Contestado c = contestado(40);
        decidir(c.freteId(), "4500").andExpect(status().isOk());
        webhook("""
                {"idEvento": "evt-%s", "tipo": "PAGAMENTO_ESTORNADO", "cobrancaId": "%s"}"""
                .formatted(UUID.randomUUID(), c.cobrancaId()));

        assertThat(pagamentoService.devolucoesPendentes()).doesNotContain(c.pagamentoId());
        pagamentoService.devolverAoContratante(c.pagamentoId());

        assertThat(devolvidos(c)).isEmpty();
    }

    // ---------- auxiliares ----------

    private record Contestado(String freteId, UUID pagamentoId, String cobrancaId) {
    }

    /** Fechado por R$ 10.000,00, pago, entregue e contestado, com a janela de contestação vencida. */
    private Contestado contestado(int adiantamento) throws Exception {
        String freteId = freteAceito(adiantamento);
        String pagamento = cobrar(freteId);
        String cobrancaId = JsonPath.read(pagamento, "$.cobrancaId");
        pagar(cobrancaId);
        return entregarEContestar(freteId, UUID.fromString(JsonPath.read(pagamento, "$.id")), cobrancaId);
    }

    private Contestado entregarEContestar(String freteId, UUID pagamentoId, String cobrancaId) throws Exception {
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        mvc.perform(multipart("/api/fretes/{id}/canhoto", freteId)
                        .file(new MockMultipartFile("foto", "foto.png", "image/png", PNG))
                        .file(new MockMultipartFile("assinatura", "assinatura.png", "image/png", PNG))
                        .param("nomeRecebedor", "Joana Recebedora")
                        .param("latitude", "-23.5505").param("longitude", "-46.6333").with(motorista))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/fretes/{id}/canhoto/contestacao", freteId).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Faltaram 2 paletes\"}"))
                .andExpect(status().isOk());
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        return new Contestado(freteId, pagamentoId, cobrancaId);
    }

    private ResultActions decidir(String freteId, String valorMotorista) throws Exception {
        return resolver(freteId, """
                {"resolucao": "CONTESTACAO_PROCEDENTE", "valorMotorista": %s, "observacao": "Dois paletes faltando"}"""
                .formatted(valorMotorista));
    }

    private ResultActions resolver(String freteId, String corpo) throws Exception {
        return mvc.perform(post("/api/fretes/{id}/canhoto/resolucao", freteId).with(admin)
                .contentType(MediaType.APPLICATION_JSON).content(corpo));
    }

    private ResultActions pagamento(String freteId) throws Exception {
        return mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa)).andExpect(status().isOk());
    }

    /** O mesmo que o LiberacaoSaldoJob faz, só para este pagamento. */
    private void rodarJob(UUID pagamentoId) {
        if (pagamentoService.devolucoesPendentes().contains(pagamentoId)) {
            pagamentoService.devolverAoContratante(pagamentoId);
        }
        if (pagamentoService.adiantamentosPendentes().contains(pagamentoId)) {
            pagamentoService.retentarAdiantamento(pagamentoId);
        }
        if (pagamentoService.saldosProntos().contains(pagamentoId)) {
            pagamentoService.liberarSaldo(pagamentoId);
        }
    }

    /** Mais que os 2 minutos em que um envio sem resposta ainda pode estar no meio do caminho. */
    private void passarOTempo(UUID pagamentoId) {
        jdbc.update("UPDATE repasse SET tentado_em = ? WHERE pagamento_id = ?",
                Timestamp.from(Instant.now().minus(Duration.ofMinutes(3))), pagamentoId);
    }

    private List<String> pixDoMotorista(String freteId) {
        return psp.transferencias().stream().filter(t -> t.descricao().contains(freteId))
                .map(t -> t.valor().toPlainString()).toList();
    }

    private List<String> devolvidos(Contestado c) {
        return psp.devolucoes(c.cobrancaId()).stream().map(d -> d.valor().toPlainString()).toList();
    }

    private void avisarDevolucao(String tipo, String cobrancaId, String referencia) throws Exception {
        webhook("""
                {"idEvento": "evt-%s", "tipo": "%s", "cobrancaId": "%s", "referencia": "%s", "motivo": "Conta encerrada"}"""
                .formatted(UUID.randomUUID(), tipo, cobrancaId, referencia));
    }

    private void pagar(String cobrancaId) throws Exception {
        webhook("""
                {"idEvento": "evt-%s", "tipo": "PAGAMENTO_CONFIRMADO", "cobrancaId": "%s"}"""
                .formatted(UUID.randomUUID(), cobrancaId));
    }

    private void webhook(String corpo) throws Exception {
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                .contentType(MediaType.APPLICATION_JSON).content(corpo)).andExpect(status().isOk());
    }

    private String cobrar(String freteId) throws Exception {
        return mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
    }

    private String freteAceito(int adiantamento) throws Exception {
        String freteId = id(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                         "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                         "pesoKg": 5000, "valorACombinar": true, "dataColeta": "2099-03-10"}"""));
        String propostaId = id(post("/api/fretes/{id}/propostas", freteId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"veiculoId": "%s", "valor": 10000.00, "adiantamentoPercentual": %d}"""
                        .formatted(veiculoId, adiantamento)));
        mvc.perform(post("/api/propostas/{id}/aceite", propostaId).with(empresa)).andExpect(status().isOk());
        return freteId;
    }

    private String id(RequestBuilder pedido) throws Exception {
        return JsonPath.read(mvc.perform(pedido).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }
}

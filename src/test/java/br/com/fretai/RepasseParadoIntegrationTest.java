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
import br.com.fretai.pagamento.domain.GatewayPagamento;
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
        "fretai.admin.email=admin.repasse@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=91234505762", "fretai.suporte.telefone=71900000001"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Pix que não chegou ao motorista: a fila do admin e o reenvio")
class RepasseParadoIntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 9, 9};
    private static final String TEL_MOTORISTA = "71981110003";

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
                i.getArgument(0), "Pagadora Dois Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
        if (admin == null) {
            admin = Login.como(mvc, "admin.repasse@fretai.dev", "senhaDoAdmin123");
            empresaId = id(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                    {"cnpj": "08812378000100", "tipo": "EMBARCADOR", "telefone": "1133334444",
                     "responsavel": {"cpf": "91234506491", "nome": "Responsável", "email": "repasse@empresa.com",
                                     "senha": "senhaForte1", "telefone": "11999998888"}}"""));
            empresa = Login.como(mvc, "repasse@empresa.com");
            motoristaId = id(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                    {"cpf": "91234507110", "nome": "Davi Sem Pix", "email": "repasse@email.com", "senha": "senhaForte1",
                     "telefone": "%s", "tipoVeiculo": "CAMINHAO", "placa": "REP1A11"}""".formatted(TEL_MOTORISTA)));
            motorista = Login.como(mvc, "repasse@email.com");
            veiculoId = id(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                    .contentType(MediaType.APPLICATION_JSON).content("""
                            {"placa": "REP2B22", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "TRUCK",
                             "carroceria": "BAU", "numeroEixos": 3, "rastreador": false}"""));
        }
        mudarChave("chave.antiga@email.com");
    }

    @AfterEach
    void pspDeVolta() {
        psp.recusarNaHora(null);
        psp.foraDoAr(false);
    }

    @Test
    @DisplayName("Três falhas seguidas: entra na fila com o que o admin precisa saber, e o motorista e o suporte são avisados")
    void entraNaFila() throws Exception {
        Parado parado = adiantamentoParado();

        String fila = "$[?(@.freteId == '" + parado.freteId() + "')]";
        fila().andExpect(jsonPath(fila + ".parcela").value("ADIANTAMENTO"))
                .andExpect(jsonPath(fila + ".valor").value(4000.00))
                .andExpect(jsonPath(fila + ".tentativas").value(3))
                .andExpect(jsonPath(fila + ".motivo").value("Chave Pix não encontrada"))
                .andExpect(jsonPath(fila + ".destinatario").value("Davi Sem Pix"))
                .andExpect(jsonPath(fila + ".telefone").value(TEL_MOTORISTA))
                .andExpect(jsonPath(fila + ".chaveTrocada").value(false));
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.PIX_NAO_CHEGOU
                && m.telefone().equals(TEL_MOTORISTA)));
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.PIX_PARADO
                && m.telefone().equals("71900000001")));

        mudarChave("chave.nova@email.com");
        fila().andExpect(jsonPath(fila + ".chaveTrocada").value(true));
        // A chave em si não aparece: para reenviar não precisa, e ela pode ser o CPF ou o telefone.
        assertThat(fila().andReturn().getResponse().getContentAsString()).doesNotContain("@email.com");
    }

    @Test
    @DisplayName("O reenvio vai para a chave atual do motorista, fica na trilha com quem mandou e sai da fila")
    void reenviaParaAChaveAtual() throws Exception {
        Parado parado = adiantamentoParado();
        mudarChave("chave.nova@email.com");

        reenviar(parado.repasseId()).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ENVIADO"));

        assertThat(chavesUsadas(parado.freteId())).containsExactly("chave.nova@email.com");
        fila().andExpect(jsonPath("$[?(@.freteId == '" + parado.freteId() + "')]").isEmpty());
        mvc.perform(get("/api/fretes/{id}/pagamento", parado.freteId()).with(motorista))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"));
        mvc.perform(get("/api/fretes/{id}/eventos", parado.freteId()).with(motorista))
                .andExpect(jsonPath("$[-1:].autorPapel").value("ADMIN"))
                .andExpect(jsonPath("$[-1:].observacao")
                        .value("Pix do adiantamento reenviado pelo suporte, para a chave Pix nova do motorista."));
    }

    @Test
    @DisplayName("Dois cliques no reenvio mandam um Pix só: o segundo → 409")
    void reenviarDuasVezes() throws Exception {
        Parado parado = adiantamentoParado();
        reenviar(parado.repasseId()).andExpect(status().isOk());

        reenviar(parado.repasseId()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Este Pix não está mais parado. Atualize a fila."));

        assertThat(chavesUsadas(parado.freteId())).hasSize(1);
    }

    @Test
    @DisplayName("PSP fora do ar no reenvio: o pedido não se perde, e o job manda sem ninguém clicar de novo")
    void pspForaDoArNoReenvio() throws Exception {
        Parado parado = adiantamentoParado();
        psp.foraDoAr(true);
        reenviar(parado.repasseId()).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("EM_ENVIO"));
        psp.foraDoAr(false);
        assertThat(chavesUsadas(parado.freteId())).isEmpty();

        jdbc.update("UPDATE repasse SET tentado_em = ? WHERE pagamento_id = ?",
                Timestamp.from(Instant.now().minus(Duration.ofMinutes(3))), parado.pagamentoId());
        pagamentoService.retentarAdiantamento(parado.pagamentoId());

        assertThat(chavesUsadas(parado.freteId())).containsExactly("chave.antiga@email.com");
        mvc.perform(get("/api/fretes/{id}/pagamento", parado.freteId()).with(motorista))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"));
    }

    @Test
    @DisplayName("O reenvio que falha ganha mais duas tentativas do job; depois volta para a fila")
    void reenvioQueFalhaVoltaParaAFila() throws Exception {
        Parado parado = adiantamentoParado();
        psp.recusarNaHora("Conta encerrada");
        reenviar(parado.repasseId()).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("FALHOU"));
        fila().andExpect(jsonPath("$[?(@.freteId == '" + parado.freteId() + "')]").isEmpty());

        for (int rodada = 1; rodada <= 4; rodada++) {
            pagamentoService.retentarAdiantamento(parado.pagamentoId());
        }

        fila().andExpect(jsonPath("$[?(@.freteId == '" + parado.freteId() + "')].tentativas").value(6))
                .andExpect(jsonPath("$[?(@.freteId == '" + parado.freteId() + "')].motivo").value("Conta encerrada"));
    }

    @Test
    @DisplayName("Saldo parado com ocorrência aberta não sai pelo reenvio: primeiro resolve a ocorrência")
    void saldoComOcorrenciaNaoSai() throws Exception {
        Parado parado = saldoParado();
        mvc.perform(post("/api/fretes/{id}/ocorrencias", parado.freteId()).with(empresa)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tipo\":\"DIVERGENCIA_NA_ENTREGA\",\"descricao\":\"Faltaram duas caixas.\"}"))
                .andExpect(status().isCreated());

        reenviar(parado.repasseId()).andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.detail")
                .value("O saldo está guardado por uma contestação ou ocorrência. Resolva antes de reenviar."));

        assertThat(chavesUsadas(parado.freteId())).as("só o adiantamento").hasSize(1);
    }

    @Test
    @DisplayName("Motorista sem chave Pix: não há para onde mandar")
    void semChave() throws Exception {
        Parado parado = adiantamentoParado();
        jdbc.update("UPDATE motorista SET chave_pix = NULL WHERE id = ?", UUID.fromString(motoristaId));

        reenviar(parado.repasseId()).andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.detail")
                .value("O motorista está sem chave Pix. Peça para ele cadastrar uma no Perfil."));
    }

    @Test
    @DisplayName("Só o admin vê a fila e reenvia; repasse que não existe → 404")
    void soAdmin() throws Exception {
        Parado parado = adiantamentoParado();

        for (RequestPostProcessor outro : List.of(motorista, empresa)) {
            mvc.perform(get("/api/admin/repasses/parados").with(outro)).andExpect(status().isForbidden());
            mvc.perform(post("/api/admin/repasses/{id}/reenvio", parado.repasseId()).with(outro))
                    .andExpect(status().isForbidden());
        }
        reenviar(UUID.randomUUID()).andExpect(status().isNotFound());
    }

    // ---------- auxiliares ----------

    private record Parado(String freteId, UUID pagamentoId, UUID repasseId) {
    }

    private ResultActions fila() throws Exception {
        return mvc.perform(get("/api/admin/repasses/parados").with(admin)).andExpect(status().isOk());
    }

    private ResultActions reenviar(UUID repasseId) throws Exception {
        return mvc.perform(post("/api/admin/repasses/{id}/reenvio", repasseId).with(admin));
    }

    /** A carga saiu, e o Pix do adiantamento foi recusado três vezes. */
    private Parado adiantamentoParado() throws Exception {
        String freteId = freteAceito();
        UUID pagamentoId = cobrarEPagar(freteId);
        psp.recusarNaHora("Chave Pix não encontrada");
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        pagamentoService.retentarAdiantamento(pagamentoId);
        pagamentoService.retentarAdiantamento(pagamentoId);
        psp.recusarNaHora(null);
        return new Parado(freteId, pagamentoId, repasseParado(pagamentoId));
    }

    private Parado saldoParado() throws Exception {
        String freteId = freteAceito();
        UUID pagamentoId = cobrarEPagar(freteId);
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        mvc.perform(multipart("/api/fretes/{id}/canhoto", freteId)
                        .file(new MockMultipartFile("foto", "foto.png", "image/png", PNG))
                        .file(new MockMultipartFile("assinatura", "assinatura.png", "image/png", PNG))
                        .param("nomeRecebedor", "Joana Recebedora")
                        .param("latitude", "-23.5505").param("longitude", "-46.6333").with(motorista))
                .andExpect(status().isCreated());
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        psp.recusarNaHora("Chave Pix não encontrada");
        for (int rodada = 1; rodada <= 3; rodada++) {
            pagamentoService.liberarSaldo(pagamentoId);
        }
        psp.recusarNaHora(null);
        return new Parado(freteId, pagamentoId, repasseParado(pagamentoId));
    }

    /** Pela tentativa, e não pela data: o relógio anda de milissegundo em milissegundo, e duas podem empatar. */
    private UUID repasseParado(UUID pagamentoId) {
        return jdbc.queryForObject(
                "SELECT id FROM repasse WHERE pagamento_id = ? AND status = 'FALHOU' ORDER BY tentativa DESC LIMIT 1",
                UUID.class, pagamentoId);
    }

    private List<String> chavesUsadas(String freteId) {
        return psp.transferencias().stream().filter(t -> t.descricao().contains(freteId))
                .map(GatewayPagamento.Transferencia::chavePix).toList();
    }

    private void mudarChave(String chave) throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"chavePix\": \"%s\", \"senhaAtual\": \"senhaForte1\"}".formatted(chave)))
                .andExpect(status().isOk());
    }

    private UUID cobrarEPagar(String freteId) throws Exception {
        String pagamento = mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"idEvento": "evt-%s", "tipo": "PAGAMENTO_CONFIRMADO", "cobrancaId": "%s"}"""
                                .formatted(UUID.randomUUID(), JsonPath.<String>read(pagamento, "$.cobrancaId"))))
                .andExpect(status().isOk());
        return UUID.fromString(JsonPath.read(pagamento, "$.id"));
    }

    /** Fechado por R$ 10.000,00, com 40% de adiantamento. */
    private String freteAceito() throws Exception {
        String freteId = id(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                         "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                         "pesoKg": 5000, "valorACombinar": true, "dataColeta": "2099-03-10"}"""));
        String propostaId = id(post("/api/fretes/{id}/propostas", freteId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"veiculoId": "%s", "valor": 10000.00, "adiantamentoPercentual": 40}""".formatted(veiculoId)));
        mvc.perform(post("/api/propostas/{id}/aceite", propostaId).with(empresa)).andExpect(status().isOk());
        return freteId;
    }

    private String id(RequestBuilder pedido) throws Exception {
        return JsonPath.read(mvc.perform(pedido).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }
}

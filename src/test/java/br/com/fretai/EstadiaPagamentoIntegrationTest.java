package br.com.fretai;

import br.com.fretai.calendario.domain.FeriadoGateway;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
import br.com.fretai.pagamento.application.CobrancaDaEstadia;
import br.com.fretai.pagamento.application.PagamentoService;
import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.infra.FakeGatewayPagamento;
import br.com.fretai.reputacao.domain.PontualidadePagamentos;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import br.com.fretai.support.Login;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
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
        "fretai.admin.email=admin.estadia@fretai.dev", "fretai.admin.senha=senhaDoAdmin123",
        "fretai.admin.cpf=37741590170"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Estadia: a cobrança por Pix, separada da do frete, e o repasse ao motorista")
class EstadiaPagamentoIntegrationTest {

    private static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 9, 9};
    private static final String TEL_EMPRESA = "1133335577";
    private static final String TEL_MOTORISTA = "71981110044";
    private static final String CHAVE = "estadia.chave@email.com";
    /** 10 t × R$ 2,50 × 3 h: parado 7h30, com 5 h livres. */
    private static final BigDecimal TRES_HORAS = new BigDecimal("75.00");
    private static final Duration SETE_E_MEIA = Duration.ofMinutes(450);

    @Autowired private MockMvc mvc;
    @Autowired private FakeGatewayPagamento psp;
    @Autowired private PagamentoService pagamentoService;
    @Autowired private CobrancaDaEstadia cobrancaDaEstadia;
    @Autowired private PontualidadePagamentos pontualidade;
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

    /** A classe do PostgreSQL herda estes testes: as contas são criadas de novo em cada banco. */
    @BeforeAll
    static void bancoNovo() {
        admin = null;
        empresa = null;
        motorista = null;
    }

    @BeforeEach
    void preparar() throws Exception {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("50"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                i.getArgument(0), "Pátio Cheio Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Comércio", "São Paulo", "SP", "01001000"));
        if (admin == null) {
            admin = Login.como(mvc, "admin.estadia@fretai.dev", "senhaDoAdmin123");
            empresaId = id(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                    {"cnpj": "37741590000113", "tipo": "EMBARCADOR", "telefone": "%s",
                     "responsavel": {"cpf": "37741590251", "nome": "Responsável", "email": "estadia@empresa.com",
                                     "senha": "senhaForte1", "telefone": "11999997777"}}""".formatted(TEL_EMPRESA)));
            empresa = Login.como(mvc, "estadia@empresa.com");
            motoristaId = id(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                    {"cpf": "37741590332", "nome": "Rui na Fila", "email": "estadia@email.com", "senha": "senhaForte1",
                     "telefone": "%s", "tipoVeiculo": "CAMINHAO", "placa": "EST1A11"}""".formatted(TEL_MOTORISTA)));
            motorista = Login.como(mvc, "estadia@email.com");
            veiculoId = id(post("/api/motoristas/{id}/veiculos", motoristaId).with(motorista)
                    .contentType(MediaType.APPLICATION_JSON).content("""
                            {"placa": "EST2B22", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "TRUCK",
                             "carroceria": "BAU", "numeroEixos": 3, "capacidadeKg": 10000, "rastreador": false}"""));
        }
        mvc.perform(put("/api/motoristas/{id}/chave-pix", motoristaId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"chavePix\": \"%s\", \"senhaAtual\": \"senhaForte1\"}".formatted(CHAVE)))
                .andExpect(status().isOk());
    }

    /** Quem deve estadia não publica: a dívida de um teste não pode travar o frete do próximo. */
    @AfterEach
    void semDividas() {
        jdbc.update("UPDATE frete SET estadia_a_pagar = NULL WHERE estadia_a_pagar IS NOT NULL");
    }

    @AfterEach
    void pspDeVolta() {
        psp.recusarNaHora(null);
        psp.foraDoAr(false);
        psp.demorar(Duration.ZERO);
    }

    @Test
    @DisplayName("Quem contratou paga depois da entrega, e o valor inteiro vai para o motorista, sem mexer no dinheiro do frete")
    void caminhoFeliz() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        gerar(freteId, empresa).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("A estadia é cobrada depois da entrega, com o tempo parado já fechado."));
        buscar(freteId, empresa).andExpect(status().isNotFound());

        entregar(freteId);
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.ESTADIA_A_PAGAR
                && m.telefone().equals(TEL_EMPRESA) && m.texto().contains("75,00")));

        gerar(freteId, empresa).andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDENTE"))
                .andExpect(jsonPath("$.valor").value(75.00))
                .andExpect(jsonPath("$.freteId").value(freteId))
                .andExpect(jsonPath("$.pixCopiaECola").isNotEmpty())
                .andExpect(jsonPath("$.pixQrCodeBase64").isNotEmpty())
                .andExpect(jsonPath("$.vencimento").isNotEmpty())
                .andExpect(jsonPath("$.repassadoEm").isEmpty());

        confirmarPix(freteId, null);

        assertThat(pixDaEstadia(freteId)).singleElement().satisfies(pix -> {
            assertThat(pix.valor()).isEqualByComparingTo(TRES_HORAS);
            assertThat(pix.chavePix()).isEqualTo(CHAVE);
        });
        buscar(freteId, motorista).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LIBERADO"))
                .andExpect(jsonPath("$.pagoEm").isNotEmpty())
                .andExpect(jsonPath("$.repassadoEm").isNotEmpty())
                .andExpect(jsonPath("$.pixCopiaECola").isEmpty());
        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.ESTADIA_PAGA
                && m.telefone().equals(TEL_MOTORISTA) && m.texto().contains("75,00")));

        // O dinheiro do frete segue o caminho dele, com a estadia já paga.
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(jsonPath("$.status").value("ADIANTAMENTO_LIBERADO"))
                .andExpect(jsonPath("$.valorTotal").value(10000.00));
        mvc.perform(get("/api/fretes/{id}", freteId).with(empresa)).andExpect(jsonPath("$.status").value("ENTREGUE"));
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        assertThat(pagamentoService.liberarSaldo(pagamentoDoFrete(freteId))).isTrue();
        mvc.perform(get("/api/fretes/{id}", freteId).with(empresa)).andExpect(jsonPath("$.status").value("PAGO"));
        gerar(freteId, empresa).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("A estadia deste frete já tem uma cobrança."));
    }

    @Test
    @DisplayName("Com o saldo já liberado, a estadia ainda pode ser cobrada")
    void depoisDoFretePago() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        pagamentoService.agendarSaldo(UUID.fromString(freteId), Instant.now().minusSeconds(1));
        assertThat(pagamentoService.liberarSaldo(pagamentoDoFrete(freteId))).isTrue();

        gerar(freteId, empresa).andExpect(status().isCreated());
        confirmarPix(freteId, null);

        buscar(freteId, empresa).andExpect(jsonPath("$.status").value("LIBERADO"));
        mvc.perform(get("/api/fretes/{id}", freteId).with(empresa)).andExpect(jsonPath("$.status").value("PAGO"));
    }

    @Test
    @DisplayName("Dentro das horas livres não há o que cobrar, e ninguém é avisado")
    void semEstadia() throws Exception {
        String freteId = freteACaminho(Duration.ofHours(4));
        entregar(freteId);

        gerar(freteId, empresa).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Este frete não tem estadia a pagar."));
        verify(notificador, never()).enviar(argThat(m -> m.tipo() == TipoNotificacao.ESTADIA_A_PAGAR));
    }

    @Test
    @DisplayName("Só quem contratou (ou o admin) gera; só quem participa vê")
    void quemPode() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        gerar(freteId, motorista).andExpect(status().isForbidden());
        gerar(UUID.randomUUID().toString(), empresa).andExpect(status().isNotFound());
        mvc.perform(post("/api/fretes/{id}/estadia/pagamento", freteId)).andExpect(status().isUnauthorized());

        gerar(freteId, admin).andExpect(status().isCreated());
        buscar(freteId, admin).andExpect(status().isOk());

        id(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "37741590413", "nome": "Outro Motorista", "email": "curioso.estadia@email.com",
                 "senha": "senhaForte1", "telefone": "71981110045", "tipoVeiculo": "CAMINHAO", "placa": "EST9Z99"}"""));
        buscar(freteId, Login.como(mvc, "curioso.estadia@email.com")).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Dois cliques ao mesmo tempo: uma cobrança vale, e a que sobrou é cancelada no PSP")
    void doisCliques() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        psp.demorar(Duration.ofMillis(400));
        List<Integer> respostas = new ArrayList<>();
        try (ExecutorService cliques = Executors.newFixedThreadPool(2)) {
            Callable<Integer> clique = () -> gerar(freteId, empresa).andReturn().getResponse().getStatus();
            for (Future<Integer> resposta : cliques.invokeAll(List.of(clique, clique))) {
                respostas.add(resposta.get());
            }
        }
        assertThat(respostas).containsExactlyInAnyOrder(201, 409);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pagamento WHERE frete_id = ? AND finalidade = 'ESTADIA'",
                Integer.class, UUID.fromString(freteId))).isEqualTo(1);
        assertThat(psp.foiEstornada(cobranca(freteId))).isFalse();
        assertThat(psp.cobrancasAbertas("estadia-" + freteId)).containsExactly(cobranca(freteId));
    }

    @Test
    @DisplayName("Pix com valor a menos não quita a estadia")
    void valorAMenos() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        gerar(freteId, empresa).andExpect(status().isCreated());

        confirmarPix(freteId, "74.99");

        buscar(freteId, empresa).andExpect(jsonPath("$.status").value("PENDENTE"));
        assertThat(pixDaEstadia(freteId)).isEmpty();
    }

    @Test
    @DisplayName("PSP fora do ar quando o Pix cai: a estadia fica paga, e o job manda ao motorista depois, uma vez só")
    void pspForaDoAr() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        UUID estadia = UUID.fromString(id(post("/api/fretes/{id}/estadia/pagamento", freteId).with(empresa)));
        psp.foraDoAr(true);
        confirmarPix(freteId, null);
        buscar(freteId, empresa).andExpect(jsonPath("$.status").value("RETIDO"));
        assertThat(cobrancaDaEstadia.repassesPendentes()).contains(estadia);
        // Não é o adiantamento do frete: aquele já foi, e outro iria com o valor errado.
        assertThat(pagamentoService.adiantamentosPendentes()).doesNotContain(estadia);

        psp.foraDoAr(false);
        jdbc.update("UPDATE repasse SET tentado_em = ? WHERE pagamento_id = ?",
                Timestamp.from(Instant.now().minus(Duration.ofMinutes(5))), estadia);
        cobrancaDaEstadia.repassar(estadia);
        cobrancaDaEstadia.repassar(estadia);

        assertThat(pixDaEstadia(freteId)).hasSize(1);
        buscar(freteId, empresa).andExpect(jsonPath("$.status").value("LIBERADO"));
        assertThat(cobrancaDaEstadia.repassesPendentes()).doesNotContain(estadia);
    }

    @Test
    @DisplayName("O Pix da estadia recusado três vezes entra na fila do admin, e o reenvio chega")
    void parado() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        UUID estadia = UUID.fromString(id(post("/api/fretes/{id}/estadia/pagamento", freteId).with(empresa)));
        psp.recusarNaHora("Chave Pix não encontrada");
        confirmarPix(freteId, null);
        cobrancaDaEstadia.repassar(estadia);
        cobrancaDaEstadia.repassar(estadia);
        psp.recusarNaHora(null);

        String fila = "$[?(@.freteId == '" + freteId + "')]";
        String parados = mvc.perform(get("/api/admin/repasses/parados").with(admin)).andExpect(status().isOk())
                .andExpect(jsonPath(fila + ".parcela").value("ESTADIA"))
                .andExpect(jsonPath(fila + ".valor").value(75.00))
                .andExpect(jsonPath(fila + ".destinatario").value("Rui na Fila"))
                .andReturn().getResponse().getContentAsString();
        String repasseId = JsonPath.<List<String>>read(parados, fila + ".id").getFirst();
        mvc.perform(post("/api/admin/repasses/{id}/reenvio", repasseId).with(admin)).andExpect(status().isOk());

        assertThat(pixDaEstadia(freteId)).hasSize(1);
        buscar(freteId, empresa).andExpect(jsonPath("$.status").value("LIBERADO"));
        mvc.perform(get("/api/fretes/{id}/eventos", freteId).with(empresa))
                .andExpect(jsonPath("$[?(@.observacao == 'Pix da estadia reenviado pelo suporte.')]").exists());
    }

    @Test
    @DisplayName("O banco devolve o Pix da estadia: ela volta a esperar o envio")
    void pixQueVolta() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        UUID estadia = UUID.fromString(id(post("/api/fretes/{id}/estadia/pagamento", freteId).with(empresa)));
        confirmarPix(freteId, null);

        webhook("""
                {"idEvento": "evt-%s", "tipo": "TRANSFERENCIA_FALHOU", "transferenciaId": "%s", "motivo": "Conta encerrada"}"""
                .formatted(UUID.randomUUID(), jdbc.queryForObject(
                        "SELECT transferencia_id FROM repasse WHERE pagamento_id = ?", String.class, estadia)));

        buscar(freteId, motorista).andExpect(jsonPath("$.status").value("RETIDO"))
                .andExpect(jsonPath("$.repassadoEm").isEmpty());
        cobrancaDaEstadia.repassar(estadia);
        buscar(freteId, motorista).andExpect(jsonPath("$.status").value("LIBERADO"));
        assertThat(pixDaEstadia(freteId)).hasSize(2);
    }

    @Test
    @DisplayName("Contestar a entrega segura o saldo do frete, e não a estadia que já foi cobrada")
    void contestacao() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        gerar(freteId, empresa).andExpect(status().isCreated());

        mvc.perform(post("/api/fretes/{id}/canhoto/contestacao", freteId).with(empresa)
                .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Caixa amassada\"}"))
                .andExpect(status().is2xxSuccessful());

        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(jsonPath("$.valorTotal").value(10000.00))
                .andExpect(jsonPath("$.saldoBloqueado").value(true));
        confirmarPix(freteId, null);
        buscar(freteId, empresa).andExpect(jsonPath("$.status").value("LIBERADO"));
    }

    @Test
    @DisplayName("Cobrança cancelada no PSP: dá para gerar outra")
    void outraDepoisDeCancelada() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        gerar(freteId, empresa).andExpect(status().isCreated());
        String primeira = cobranca(freteId);
        webhook("{\"idEvento\": \"evt-%s\", \"tipo\": \"PAGAMENTO_ESTORNADO\", \"cobrancaId\": \"%s\"}"
                .formatted(UUID.randomUUID(), primeira));

        buscar(freteId, empresa).andExpect(status().isNotFound());
        gerar(freteId, empresa).andExpect(status().isCreated());
        assertThat(cobranca(freteId)).isNotEqualTo(primeira);
    }

    @Test
    @DisplayName("Motorista sem chave Pix: nada é cobrado antes de haver para onde mandar")
    void semChave() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        jdbc.update("UPDATE motorista SET chave_pix = NULL WHERE id = ?", UUID.fromString(motoristaId));

        gerar(freteId, empresa).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("O motorista ainda não cadastrou a chave Pix para receber."));
    }

    @Test
    @DisplayName("A estadia recebida entra no comprovante de renda, com o nome dela")
    void comprovanteDeRenda() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        gerar(freteId, empresa).andExpect(status().isCreated());
        confirmarPix(freteId, null);

        YearMonth mes = YearMonth.now(ZoneId.of("America/Sao_Paulo"));
        String linhas = "$.linhas[?(@.freteId == '" + freteId + "'";
        mvc.perform(post("/api/motoristas/{id}/comprovantes-renda", motoristaId).with(motorista)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"de\": \"%s\", \"ate\": \"%s\"}".formatted(mes, mes)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath(linhas + ")].parcela").value(
                        org.hamcrest.Matchers.containsInAnyOrder("Adiantamento", "Estadia")))
                .andExpect(jsonPath(linhas + " && @.parcela == 'Estadia')].valor").value(75.00));
    }

    @Test
    @DisplayName("Estadia não paga não conta contra o \"% de saldos pagos em dia\" da empresa")
    void foraDaPontualidade() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        gerar(freteId, empresa).andExpect(status().isCreated());
        PontualidadePagamentos.Pontualidade antes = pontualidade.daEmpresa(UUID.fromString(empresaId));

        jdbc.update("UPDATE pagamento SET vencimento = ? WHERE cobranca_id = ?",
                Timestamp.from(Instant.now().minus(Duration.ofDays(1))), cobranca(freteId));

        assertThat(pontualidade.daEmpresa(UUID.fromString(empresaId))).isEqualTo(antes);
    }

    @Test
    @DisplayName("Quem contratou cancela com o caminhão parado na coleta: o Pix do frete volta, e a estadia é cobrada à parte")
    void canceladoDepoisDaEspera() throws Exception {
        String freteId = freteNaColeta(SETE_E_MEIA);
        cancelar(freteId, empresa);

        verify(notificador).enviar(argThat(m -> m.tipo() == TipoNotificacao.ESTADIA_A_PAGAR
                && m.telefone().equals(TEL_EMPRESA) && m.texto().contains("75,00")));
        mvc.perform(get("/api/fretes/{id}", freteId).with(empresa)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELADO"))
                .andExpect(jsonPath("$.estadia.aPagar").value(75.00));
        mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ESTORNADO"));

        gerar(freteId, empresa).andExpect(status().isCreated()).andExpect(jsonPath("$.valor").value(75.00));
        confirmarPix(freteId, null);

        assertThat(pixDaEstadia(freteId)).singleElement()
                .satisfies(pix -> assertThat(pix.valor()).isEqualByComparingTo(TRES_HORAS));
    }

    @Test
    @DisplayName("O job que devolve o Pix de frete cancelado não devolve a estadia, nem antes nem depois de paga")
    void estornoNaoLevaAEstadia() throws Exception {
        String freteId = freteNaColeta(SETE_E_MEIA);
        cancelar(freteId, empresa);
        gerar(freteId, empresa).andExpect(status().isCreated());
        UUID estadia = UUID.fromString(JsonPath.read(buscar(freteId, empresa).andReturn().getResponse()
                .getContentAsString(), "$.id"));

        assertThat(pagamentoService.estornosPendentes()).doesNotContain(estadia);
        psp.foraDoAr(true);
        confirmarPix(freteId, null);
        assertThat(pagamentoService.estornosPendentes()).doesNotContain(estadia);
        psp.foraDoAr(false);
        jdbc.update("UPDATE repasse SET tentado_em = ? WHERE pagamento_id = ?",
                Timestamp.from(Instant.now().minus(Duration.ofMinutes(5))), estadia);
        cobrancaDaEstadia.repassar(estadia);
        buscar(freteId, empresa).andExpect(jsonPath("$.status").value("LIBERADO"));
    }

    @Test
    @DisplayName("O motorista desiste depois de esperar: não há estadia a cobrar")
    void motoristaDesiste() throws Exception {
        String freteId = freteNaColeta(SETE_E_MEIA);
        cancelar(freteId, motorista);

        gerar(freteId, empresa).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Este frete não tem estadia a pagar."));
        verify(notificador, never()).enviar(argThat(m -> m.tipo() == TipoNotificacao.ESTADIA_A_PAGAR));
    }

    @Test
    @DisplayName("Quem deve estadia não publica outro frete até pagar; gerar o Pix não basta")
    void devedorNaoPublica() throws Exception {
        String freteId = freteACaminho(SETE_E_MEIA);
        publicar().andExpect(status().isCreated());
        entregar(freteId);

        publicar().andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Estadia em aberto"))
                .andExpect(jsonPath("$.detail").value("Falta pagar R$\u00a075,00 de estadia do frete São Paulo → São Paulo. "
                        + "Pague o Pix dela para publicar outro frete."));
        gerar(freteId, empresa).andExpect(status().isCreated());
        publicar().andExpect(status().isUnprocessableContent());

        confirmarPix(freteId, null);
        publicar().andExpect(status().isCreated());
    }

    @Test
    @DisplayName("Vale também para a pessoa física, e a dívida de um não trava o outro")
    void devedorPessoaFisica() throws Exception {
        String clienteId = id(post("/api/clientes").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "35241706259", "nome": "Bia Mudança", "email": "bia.estadia@email.com",
                 "senha": "senhaForte1", "telefone": "71988887766"}"""));
        RequestPostProcessor cliente = Login.como(mvc, "bia.estadia@email.com");
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        pedir(clienteId, cliente).andExpect(status().isCreated());

        jdbc.update("UPDATE frete SET empresa_id = NULL, cliente_id = ? WHERE id = ?",
                UUID.fromString(clienteId), UUID.fromString(freteId));

        pedir(clienteId, cliente).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Estadia em aberto"));
        publicar().andExpect(status().isCreated());
    }

    @Test
    @DisplayName("Fechar a conta espera o dinheiro: a estadia por pagar segura quem contratou; o Pix a caminho, o motorista")
    void contaComDinheiroEmAberto() throws Exception {
        encerrarOsOutrosFretes();
        String freteId = freteACaminho(SETE_E_MEIA);
        entregar(freteId);
        // O frete terminou e o saldo já caiu: do lado do motorista, só a estadia ainda pode segurar.
        jdbc.update("UPDATE frete SET status = 'PAGO' WHERE id = ?", UUID.fromString(freteId));
        jdbc.update("UPDATE pagamento SET status = 'LIBERADO' WHERE frete_id = ?", UUID.fromString(freteId));

        encerrarConta(empresa).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.title").value("Conta com pendência"))
                .andExpect(jsonPath("$.detail").value("Falta pagar R$\u00a075,00 de estadia do frete "
                        + "São Paulo → São Paulo. Pague o Pix dela, e aí feche a conta."));

        gerar(freteId, empresa).andExpect(status().isCreated());
        psp.foraDoAr(true);
        confirmarPix(freteId, null);
        encerrarConta(motorista).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Tem dinheiro de frete a caminho da sua conta. "
                        + "Espere o Pix cair, e aí feche a conta."));
    }

    @Test
    @DisplayName("Frete cancelado com o Pix ainda por devolver: quem pagou não fecha a conta")
    void contaComDevolucaoPendente() throws Exception {
        encerrarOsOutrosFretes();
        String freteId = freteNaColeta(Duration.ofMinutes(10));
        psp.foraDoAr(true);
        cancelar(freteId, empresa);

        encerrarConta(empresa).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("Tem dinheiro voltando para você. "
                        + "Espere o Pix cair, e aí feche a conta."));
    }

    // ---------- auxiliares ----------

    /** As contas são as mesmas na classe toda: o frete que outro teste deixou aberto também seguraria a conta. */
    private void encerrarOsOutrosFretes() {
        jdbc.update("UPDATE pagamento SET status = 'ESTORNADO' WHERE motorista_id = ?", UUID.fromString(motoristaId));
        jdbc.update("UPDATE frete SET status = 'PAGO' WHERE empresa_id = ? AND status <> 'CANCELADO'",
                UUID.fromString(empresaId));
    }

    private ResultActions encerrarConta(RequestPostProcessor quem) throws Exception {
        return mvc.perform(post("/api/conta/encerramento").with(quem).contentType(MediaType.APPLICATION_JSON)
                .content("{\"senhaAtual\": \"senhaForte1\"}"));
    }

    private ResultActions publicar() throws Exception {
        return mvc.perform(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"coleta": {"cep": "01001-000"}, "entrega": {"cep": "01310-100"},
                         "descricaoCarga": "Caixas", "especieCarga": "Diversos", "tipoCargaAntt": "CARGA_GERAL",
                         "pesoKg": 5000, "valorACombinar": true, "dataColeta": "2099-03-10"}"""));
    }

    private ResultActions pedir(String clienteId, RequestPostProcessor cliente) throws Exception {
        return mvc.perform(post("/api/fretes").with(cliente).contentType(MediaType.APPLICATION_JSON).content("""
                {"clienteId": "%s", "coleta": {"cep": "01001-000", "numero": "100"},
                 "entrega": {"cep": "01310-100", "numero": "1000"}, "nomeDestinatario": "Ana Pereira",
                 "telefoneDestinatario": "21977776666", "descricaoCarga": "Caixas", "pesoKg": 300, "valor": 250.00,
                 "categoriaVeiculo": "UTILITARIO", "tipoCarga": "CAIXAS", "dataColeta": "2099-03-10"}""".formatted(clienteId)));
    }

    private void cancelar(String freteId, RequestPostProcessor quem) throws Exception {
        mvc.perform(post("/api/fretes/{id}/cancelamento", freteId).with(quem).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\": \"A carga não ficou pronta\"}")).andExpect(status().isOk());
    }

    private ResultActions gerar(String freteId, RequestPostProcessor quem) throws Exception {
        return mvc.perform(post("/api/fretes/{id}/estadia/pagamento", freteId).with(quem));
    }

    private ResultActions buscar(String freteId, RequestPostProcessor quem) throws Exception {
        return mvc.perform(get("/api/fretes/{id}/estadia/pagamento", freteId).with(quem));
    }

    private String cobranca(String freteId) throws Exception {
        return JsonPath.read(buscar(freteId, empresa).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(), "$.cobrancaId");
    }

    private UUID pagamentoDoFrete(String freteId) throws Exception {
        return UUID.fromString(JsonPath.read(mvc.perform(get("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.id"));
    }

    private List<GatewayPagamento.Transferencia> pixDaEstadia(String freteId) {
        return psp.transferencias().stream().filter(t -> t.descricao().equals("Estadia do frete " + freteId)).toList();
    }

    /** @param valor nulo = o da cobrança */
    private void confirmarPix(String freteId, String valor) throws Exception {
        webhook("{\"idEvento\": \"evt-%s\", \"tipo\": \"PAGAMENTO_CONFIRMADO\", \"cobrancaId\": \"%s\", \"valor\": %s}"
                .formatted(UUID.randomUUID(), cobranca(freteId), valor));
    }

    private void webhook(String corpo) throws Exception {
        mvc.perform(post("/api/webhooks/pagamentos").header("X-Webhook-Token", "fake-dev")
                .contentType(MediaType.APPLICATION_JSON).content(corpo)).andExpect(status().isOk());
    }

    /** Na estrada depois de {@code parado} na coleta. */
    private String freteACaminho(Duration parado) throws Exception {
        String freteId = freteNaColeta(parado);
        mvc.perform(post("/api/fretes/{id}/inicio", freteId).with(motorista)).andExpect(status().isOk());
        return freteId;
    }

    /** Fechado por R$ 10.000,00 com 40% de adiantamento, pago, e com o caminhão há {@code parado} na coleta. */
    private String freteNaColeta(Duration parado) throws Exception {
        String freteId = JsonPath.read(publicar().andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
        String propostaId = id(post("/api/fretes/{id}/propostas", freteId).with(motorista)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"veiculoId": "%s", "valor": 10000.00, "adiantamentoPercentual": 40}""".formatted(veiculoId)));
        mvc.perform(post("/api/propostas/{id}/aceite", propostaId).with(empresa)).andExpect(status().isOk());
        String pagamento = mvc.perform(post("/api/fretes/{id}/pagamento", freteId).with(empresa))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        webhook("{\"idEvento\": \"evt-%s\", \"tipo\": \"PAGAMENTO_CONFIRMADO\", \"cobrancaId\": \"%s\"}"
                .formatted(UUID.randomUUID(), JsonPath.<String>read(pagamento, "$.cobrancaId")));
        mvc.perform(post("/api/fretes/{id}/chegada", freteId).with(motorista).contentType(MediaType.APPLICATION_JSON)
                .content("{\"latitude\": -23.5505, \"longitude\": -46.6333}")).andExpect(status().isOk());
        jdbc.update("UPDATE frete SET chegada_coleta_em = ? WHERE id = ?",
                Timestamp.from(Instant.now().minus(parado)), UUID.fromString(freteId));
        return freteId;
    }

    private void entregar(String freteId) throws Exception {
        mvc.perform(multipart("/api/fretes/{id}/canhoto", freteId)
                        .file(new MockMultipartFile("foto", "foto.png", "image/png", PNG))
                        .file(new MockMultipartFile("assinatura", "assinatura.png", "image/png", PNG))
                        .param("nomeRecebedor", "Joana Recebedora")
                        .param("latitude", "-23.5505").param("longitude", "-46.6333").with(motorista))
                .andExpect(status().isCreated());
    }

    private String id(RequestBuilder pedido) throws Exception {
        return JsonPath.read(mvc.perform(pedido).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }
}

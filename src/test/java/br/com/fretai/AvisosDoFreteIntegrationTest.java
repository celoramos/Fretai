package br.com.fretai;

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
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DisplayName("Avisos da negociação: quem precisa saber do aceite e do cancelamento")
class AvisosDoFreteIntegrationTest {

    private static final String TEL_EMPRESA = "7133330001";
    private static final String TEL_1 = "71981110001";
    private static final String TEL_2 = "71981110002";
    private static final String ROTA = "São Paulo/SP → São Paulo/SP";

    @Autowired private MockMvc mvc;

    @MockitoBean private Notificador notificador;
    @MockitoBean private EnderecoGateway enderecoGateway;
    @MockitoBean private GeocodificacaoGateway geocodificacaoGateway;
    @MockitoBean private RotaGateway rotaGateway;
    @MockitoBean private FeriadoGateway feriadoGateway;
    @MockitoBean private EmpresaGateway empresaGateway;

    private static String empresaId;
    private static RequestPostProcessor empresa;
    private static MotoristaDeTeste m1;
    private static MotoristaDeTeste m2;

    private record MotoristaDeTeste(String id, String carreta, RequestPostProcessor login) {
    }

    /** Para quem foi, de que tipo e com que parâmetros do template. */
    private record Aviso(String telefone, TipoNotificacao tipo, List<String> parametros) {
    }

    @BeforeEach
    void preparar() throws Exception {
        when(feriadoGateway.nacionaisDoAno(anyInt())).thenReturn(List.of());
        when(enderecoGateway.buscarPorCep(anyString()))
                .thenReturn(new Endereco("01001-000", "Praça da Sé", "Sé", "São Paulo", "SP"));
        when(geocodificacaoGateway.localizar(any(), any())).thenReturn(Optional.empty());
        when(rotaGateway.calcular(any(), any())).thenReturn(new Rota(new BigDecimal("430.0"), false));
        when(empresaGateway.buscarPorCnpj(anyString())).thenAnswer(i -> new DadosCnpj(
                i.getArgument(0), "Avisada Ltda", null, "ATIVA", LocalDate.of(2000, 1, 1),
                "Indústria", "São Paulo", "SP", "01001000"));
        if (empresa != null) {
            return;
        }
        empresaId = id(post("/api/empresas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cnpj": "08812367000111", "tipo": "EMBARCADOR", "telefone": "%s",
                 "responsavel": {"cpf": "91234503638", "nome": "Responsável", "email": "avisos@empresa.com",
                                 "senha": "senhaForte1", "telefone": "11999998888"}}""".formatted(TEL_EMPRESA)));
        empresa = Login.como(mvc, "avisos@empresa.com");
        m1 = motorista("91234504367", "Ana Estrada", "avisos1@email.com", TEL_1, "AVI1A11", "AVI2B22");
        m2 = motorista("91234505096", "Beto Estrada", "avisos2@email.com", TEL_2, "AVI3C33", "AVI4D44");
    }

    @Test
    @DisplayName("A empresa cancela na negociação: todos que tinham proposta em aberto são avisados")
    void cancelamentoAvisaQuemTinhaProposta() throws Exception {
        String freteId = publicar();
        propor(freteId, m1);
        propor(freteId, m2);

        cancelar(freteId, empresa);

        assertThat(avisos(TipoNotificacao.FRETE_CANCELADO)).containsExactlyInAnyOrder(
                new Aviso(TEL_1, TipoNotificacao.FRETE_CANCELADO, List.of(ROTA)),
                new Aviso(TEL_2, TipoNotificacao.FRETE_CANCELADO, List.of(ROTA)));
    }

    @Test
    @DisplayName("A empresa cancela depois do aceite: só o motorista do frete é avisado")
    void cancelamentoAvisaOMotoristaDoFrete() throws Exception {
        String freteId = publicar();
        aceitar(freteId, m1);

        cancelar(freteId, empresa);

        assertThat(avisos(TipoNotificacao.FRETE_CANCELADO))
                .containsExactly(new Aviso(TEL_1, TipoNotificacao.FRETE_CANCELADO, List.of(ROTA)));
        assertThat(avisos(TipoNotificacao.MOTORISTA_DESISTIU)).isEmpty();
    }

    @Test
    @DisplayName("O motorista desiste: a empresa é avisada, com o nome de quem saiu")
    void desistenciaAvisaOContratante() throws Exception {
        String freteId = publicar();
        aceitar(freteId, m1);

        cancelar(freteId, m1.login());

        assertThat(avisos(TipoNotificacao.MOTORISTA_DESISTIU)).containsExactly(
                new Aviso(TEL_EMPRESA, TipoNotificacao.MOTORISTA_DESISTIU, List.of("Ana Estrada", ROTA)));
        assertThat(avisos(TipoNotificacao.FRETE_CANCELADO)).isEmpty();
    }

    @Test
    @DisplayName("O motorista aceita direto: a empresa é avisada, porque falta o Pix dela")
    void aceiteDoMotoristaAvisaOContratante() throws Exception {
        String freteId = publicar();

        aceitar(freteId, m1);

        assertThat(avisos(TipoNotificacao.MOTORISTA_ACEITOU)).singleElement().satisfies(a -> {
            assertThat(a.telefone()).isEqualTo(TEL_EMPRESA);
            assertThat(a.parametros()).startsWith("Ana Estrada", ROTA).hasSize(3);
            assertThat(a.parametros().get(2)).contains("9.000,00");
        });
    }

    @Test
    @DisplayName("A empresa aceita uma proposta: ela não recebe aviso do que acabou de fazer")
    void aceiteDaEmpresaNaoAvisaElaMesma() throws Exception {
        String freteId = publicar();
        String proposta = propor(freteId, m1);

        mvc.perform(post("/api/propostas/{id}/aceite", proposta).with(empresa)).andExpect(status().isOk());

        assertThat(avisos(TipoNotificacao.FRETE_ACEITO)).extracting(Aviso::telefone).containsExactly(TEL_1);
        assertThat(avisos(TipoNotificacao.MOTORISTA_ACEITOU)).isEmpty();
    }

    @Test
    @DisplayName("A empresa recusa: só quem mandou aquela proposta é avisado, com a rota e o valor")
    void recusaAvisaOMotorista() throws Exception {
        String freteId = publicar();
        String recusada = propor(freteId, m1);
        propor(freteId, m2);

        mvc.perform(post("/api/propostas/{id}/recusa", recusada).with(empresa)).andExpect(status().isOk());

        assertThat(avisos(TipoNotificacao.PROPOSTA_RECUSADA)).singleElement().satisfies(a -> {
            assertThat(a.telefone()).isEqualTo(TEL_1);
            assertThat(a.parametros()).startsWith(ROTA).hasSize(2);
            assertThat(a.parametros().get(1)).contains("9.500,00");
        });
    }

    @Test
    @DisplayName("Chave Pix nova: o motorista é avisado, sem a chave na mensagem; repetir a mesma não avisa")
    void trocaDaChavePixAvisaOMotorista() throws Exception {
        trocarChave("beto@pix.com");
        assertThat(avisos(TipoNotificacao.CHAVE_PIX_TROCADA))
                .containsExactly(new Aviso(TEL_2, TipoNotificacao.CHAVE_PIX_TROCADA, List.of()));

        clearInvocations(notificador);
        trocarChave("beto@pix.com");
        assertThat(avisos(TipoNotificacao.CHAVE_PIX_TROCADA)).isEmpty();
    }

    // ---------- auxiliares ----------

    private void trocarChave(String chave) throws Exception {
        mvc.perform(put("/api/motoristas/{id}/chave-pix", m2.id()).with(m2.login())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"chavePix\": \"%s\", \"senhaAtual\": \"senhaForte1\"}".formatted(chave)))
                .andExpect(status().isOk());
    }

    private List<Aviso> avisos(TipoNotificacao tipo) {
        ArgumentCaptor<Notificador.Mensagem> mensagens = ArgumentCaptor.forClass(Notificador.Mensagem.class);
        verify(notificador, atLeast(0)).enviar(mensagens.capture());
        return mensagens.getAllValues().stream().filter(m -> m.tipo() == tipo)
                .map(m -> new Aviso(m.telefone(), m.tipo(), m.parametros())).toList();
    }

    private String publicar() throws Exception {
        return id(post("/api/fretes/empresa/{id}", empresaId).with(empresa)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"coleta":  {"cep": "01001-000", "latitude": -23.55, "longitude": -46.63},
                         "entrega": {"cep": "20040-002", "latitude": -22.90, "longitude": -43.17},
                         "descricaoCarga": "Paletes", "especieCarga": "Cerâmica",
                         "tipoCargaAntt": "CARGA_GERAL", "pesoKg": 20000, "valor": 9000.00,
                         "dataColeta": "2099-03-10", "veiculosAceitos": ["CARRETA"]}"""));
    }

    private String propor(String freteId, MotoristaDeTeste m) throws Exception {
        return id(post("/api/fretes/{id}/propostas", freteId).with(m.login())
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"veiculoId": "%s", "valor": 9500.00, "adiantamentoPercentual": 20,
                         "prazoEntrega": "2099-03-14"}""".formatted(m.carreta())));
    }

    private void aceitar(String freteId, MotoristaDeTeste m) throws Exception {
        mvc.perform(post("/api/fretes/{id}/aceite", freteId).with(m.login()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motoristaId\": \"%s\", \"veiculoId\": \"%s\"}".formatted(m.id(), m.carreta())))
                .andExpect(status().isOk());
    }

    private void cancelar(String freteId, RequestPostProcessor quem) throws Exception {
        clearInvocations(notificador);
        mvc.perform(post("/api/fretes/{id}/cancelamento", freteId).with(quem)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"motivo\": \"Mudou o plano\"}"))
                .andExpect(status().isOk());
    }

    private MotoristaDeTeste motorista(String cpf, String nome, String email, String telefone, String placa,
                                       String placaDaCarreta) throws Exception {
        String motoristaId = id(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON).content("""
                {"cpf": "%s", "nome": "%s", "email": "%s", "senha": "senhaForte1",
                 "telefone": "%s", "tipoVeiculo": "CAMINHAO", "placa": "%s"}"""
                .formatted(cpf, nome, email, telefone, placa)));
        RequestPostProcessor login = Login.como(mvc, email);
        String carreta = id(post("/api/motoristas/{id}/veiculos", motoristaId).with(login)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"placa": "%s", "categoria": "CAMINHAO", "rntrc": "12345678", "tipo": "CARRETA",
                         "carroceria": "SIDER", "numeroEixos": 5, "rastreador": true}""".formatted(placaDaCarreta)));
        return new MotoristaDeTeste(motoristaId, carreta, login);
    }

    private String id(org.springframework.test.web.servlet.RequestBuilder pedido) throws Exception {
        return JsonPath.read(mvc.perform(pedido).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(), "$.id");
    }
}

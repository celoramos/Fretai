package br.com.fretai.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.fretai.identidade.application.IdentidadeService;
import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import com.jayway.jsonpath.JsonPath;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.web.context.WebApplicationContext;

/**
 * Cenário dos testes da saída: um cliente pede um frete e um motorista com o rosto conferido aceita direto.
 * Quem usa precisa simular os gateways de endereço, rota e feriado, e um {@code VerificadorFacial} que aprova
 * o cadastro. CPFs, placas e e-mails saem de uma sequência: o H2 em memória é o mesmo para a suíte inteira.
 */
public final class CenarioSaida {

    public static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3};
    private static final AtomicInteger SEQUENCIA = new AtomicInteger();

    private CenarioSaida() {
    }

    public record FreteAceito(String freteId, String clienteId, RequestPostProcessor cliente, String motoristaId,
                              String nomeMotorista, RequestPostProcessor motorista) {
    }

    public static FreteAceito freteAceito(MockMvc mvc, boolean exigirRosto) throws Exception {
        int n = SEQUENCIA.incrementAndGet();
        String emailCliente = "saida.cliente" + n + "@email.com";
        String clienteId = JsonPath.read(mvc.perform(post("/api/clientes").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cpf": "%s", "nome": "Carla Cliente", "email": "%s", "senha": "senhaForte1",
                                 "telefone": "11999998888"}""".formatted(cpf(2 * n), emailCliente)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        RequestPostProcessor cliente = Login.como(mvc, emailCliente);
        String freteId = JsonPath.read(mvc.perform(post("/api/fretes").with(cliente)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"clienteId": "%s",
                                 "coleta":  {"cep": "01001-000", "numero": "100"},
                                 "entrega": {"cep": "20040-002", "numero": "50"},
                                 "nomeDestinatario": "Ana Pereira", "telefoneDestinatario": "21977776666",
                                 "descricaoCarga": "Caixa de peças", "pesoKg": 12, "valor": 180.00,
                                 "dataColeta": "2099-01-07", "categoriaVeiculo": "UTILITARIO", "tipoCarga": "CAIXAS",
                                 "exigirRostoNaSaida": %s}""".formatted(clienteId, exigirRosto)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");

        Motorista m = motorista(mvc, n);
        mvc.perform(cadastroFacial(m.id()).with(m.login())).andExpect(status().isCreated());
        aprovarRosto(mvc, m.id());
        mvc.perform(post("/api/fretes/{id}/aceite", freteId).with(m.login()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motoristaId\": \"%s\"}".formatted(m.id())))
                .andExpect(jsonPath("$.status").value("ACEITO"));
        return new FreteAceito(freteId, clienteId, cliente, m.id(), m.nome(), m.login());
    }

    public record Motorista(String id, String nome, RequestPostProcessor login) {
    }

    /** Um motorista novo, ainda sem cadastro facial. */
    public static Motorista motorista(MockMvc mvc) throws Exception {
        return motorista(mvc, SEQUENCIA.incrementAndGet());
    }

    private static Motorista motorista(MockMvc mvc, int n) throws Exception {
        String nome = "Motorista Saída " + n;
        String email = "saida.motorista" + n + "@email.com";
        String id = JsonPath.read(mvc.perform(post("/api/motoristas").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"cpf": "%s", "nome": "%s", "email": "%s", "senha": "senhaForte1",
                                 "telefone": "11988887777", "tipoVeiculo": "CAMINHAO", "placa": "%s"}"""
                                .formatted(cpf(2 * n + 1), nome, email, placa(n))))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        return new Motorista(id, nome, Login.como(mvc, email));
    }

    /** A decisão do administrador, direto no serviço: nem todo teste daqui tem um administrador para entrar. */
    public static void aprovarRosto(MockMvc mvc, String motoristaId) {
        WebApplicationContext contexto = mvc.getDispatcherServlet().getWebApplicationContext();
        UUID verificacao = contexto.getBean(VerificacaoIdentidadeRepository.class)
                .findFirstByMotoristaIdOrderByCriadoEmDesc(UUID.fromString(motoristaId)).orElseThrow().getId();
        contexto.getBean(IdentidadeService.class)
                .aprovar(verificacao, new UsuarioLogado(UUID.randomUUID(), Papel.ADMIN, null));
    }

    /** O cadastro facial: a foto da CNH e três quadros da selfie. */
    public static MockMultipartHttpServletRequestBuilder cadastroFacial(String motoristaId) {
        return multipart("/api/motoristas/{id}/identidade", motoristaId)
                .file(new MockMultipartFile("cnh", "cnh.jpg", "image/jpeg", JPEG))
                .file(quadro()).file(quadro()).file(quadro());
    }

    /** A selfie da saída: três quadros. */
    public static MockMultipartHttpServletRequestBuilder conferir(String freteId) {
        return multipart("/api/fretes/{id}/conferencia-facial", freteId).file(quadro()).file(quadro()).file(quadro());
    }

    public static MockMultipartFile quadro() {
        return new MockMultipartFile("quadros", "quadro.jpg", "image/jpeg", JPEG);
    }

    /** CPF válido a partir de uma semente. */
    static String cpf(int semente) {
        String base = "%09d".formatted(810_000_000 + semente);
        int[] d = new int[11];
        for (int i = 0; i < 9; i++) {
            d[i] = base.charAt(i) - '0';
        }
        for (int n = 9; n <= 10; n++) {
            int soma = 0;
            for (int i = 0; i < n; i++) {
                soma += d[i] * (n + 1 - i);
            }
            int resto = soma * 10 % 11;
            d[n] = resto == 10 ? 0 : resto;
        }
        StringBuilder cpf = new StringBuilder();
        for (int digito : d) {
            cpf.append(digito);
        }
        return cpf.toString();
    }

    private static String placa(int n) {
        return "S" + (char) ('A' + n / 26 % 26) + (char) ('A' + n % 26) + "1A" + "%02d".formatted(n % 100);
    }
}

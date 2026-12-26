package br.com.fretai.frete.api;

import br.com.fretai.endereco.domain.CepNaoEncontradoException;
import br.com.fretai.frete.application.BuscaFreteService;
import br.com.fretai.frete.application.FreteService;
import br.com.fretai.frete.application.PreviaFreteService;
import br.com.fretai.frete.application.PublicacaoFreteService;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Camada HTTP isolada: validação de entrada e tradução de exceção → status. */
@WebMvcTest(FreteController.class)
// Filtros de segurança desligados: aqui só interessa validação e tradução de erro. Login e permissões
// são testados de ponta a ponta nos testes de integração.
@AutoConfigureMockMvc(addFilters = false)
@DisplayName("API de fretes: validação e erros HTTP")
class FreteControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private FreteService freteService;

    @MockitoBean
    private PublicacaoFreteService publicacaoFreteService;

    @MockitoBean
    private BuscaFreteService buscaFreteService;

    @MockitoBean
    private PreviaFreteService previaFreteService;

    private static final String PEDIDO_VALIDO = """
            {
              "clienteId": "%s",
              "coleta":  {"cep": "01001-000", "numero": "100"},
              "entrega": {"cep": "%s", "numero": "50"},
              "nomeDestinatario": "Ana Pereira",
              "telefoneDestinatario": "21977776666",
              "descricaoCarga": "Caixa",
              "pesoKg": 12,
              "valor": 180.00,
              "dataColeta": "2099-01-07",
              "categoriaVeiculo": "UTILITARIO",
              "tipoCarga": "CAIXAS"
            }
            """;

    @Test
    @DisplayName("Corpo inválido → 400 com a lista de campos")
    void corpoInvalido() throws Exception {
        mvc.perform(post("/api/fretes").contentType(MediaType.APPLICATION_JSON).content("""
                        {"coleta": {"cep": "123"}, "valor": -5}
                        """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Confira os campos"))
                .andExpect(jsonPath("$.erros.clienteId").exists())
                .andExpect(jsonPath("$['erros']['coleta.cep']").exists())
                .andExpect(jsonPath("$.erros.valor").exists());
        verifyNoInteractions(freteService);
    }

    @Test
    @DisplayName("CEP inexistente → 422")
    void cepInexistente() throws Exception {
        when(freteService.solicitar(any())).thenThrow(new CepNaoEncontradoException("CEP não encontrado: 99999999"));

        mvc.perform(post("/api/fretes").contentType(MediaType.APPLICATION_JSON)
                        .content(PEDIDO_VALIDO.formatted(UUID.randomUUID(), "99999-999")))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("CEP não encontrado: 99999999"));
    }

    @Test
    @DisplayName("Frete inexistente → 404")
    void freteInexistente() throws Exception {
        UUID id = UUID.randomUUID();
        when(freteService.buscar(org.mockito.ArgumentMatchers.eq(id), any())).thenThrow(new RecursoNaoEncontradoException("Frete não encontrado."));

        mvc.perform(get("/api/fretes/{id}", id))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Transição inválida → 409")
    void transicaoInvalida() throws Exception {
        UUID id = UUID.randomUUID();
        when(freteService.concluirEntrega(eq(id), any()))
                .thenThrow(new IllegalStateException("Para concluir a entrega, a carga deve estar em trânsito."));

        mvc.perform(post("/api/fretes/{id}/conclusao", id))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Para concluir a entrega, a carga deve estar em trânsito."));
    }

    @Test
    @DisplayName("Aceite concorrente → 409")
    void aceiteConcorrente() throws Exception {
        UUID id = UUID.randomUUID();
        when(freteService.aceitar(eq(id), any(), any()))
                .thenThrow(new ObjectOptimisticLockingFailureException(Frete.class, id));

        mvc.perform(post("/api/fretes/{id}/aceite", id).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motoristaId\": \"%s\"}".formatted(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Alguém mudou isso antes de você"));
    }

    @Test
    @DisplayName("Busca sem origem ou com raio fora de 1–1000 km → 400")
    void buscaInvalida() throws Exception {
        mvc.perform(get("/api/fretes/busca").param("raioKm", "100"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros.origemInformada").exists());
        mvc.perform(get("/api/fretes/busca").param("origemCep", "13010-000").param("raioKm", "5000"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erros.raioKm").exists());
        verifyNoInteractions(buscaFreteService);
    }

    @Test
    @DisplayName("ID malformado na URL → 400 dizendo qual valor está errado")
    void idMalformado() throws Exception {
        mvc.perform(get("/api/fretes/nao-e-uuid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Não entendemos o pedido"))
                .andExpect(jsonPath("$.detail").value("O valor informado em \"id\" está em formato inválido."));
    }

    @Test
    @DisplayName("JSON quebrado → 400 em português")
    void jsonQuebrado() throws Exception {
        mvc.perform(post("/api/fretes").contentType(MediaType.APPLICATION_JSON).content("{\"coleta\": "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Não entendemos o pedido"))
                .andExpect(jsonPath("$.detail").value("Não foi possível ler os dados enviados. Confira o formato."));
        verifyNoInteractions(freteService);
    }

    @Test
    @DisplayName("Status que não existe → 400 com os que existem, sem nome de classe")
    void statusDesconhecido() throws Exception {
        mvc.perform(get("/api/fretes").param("status", "voando"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("PUBLICADO, PROPOSTA_ENVIADA")))
                .andExpect(jsonPath("$.detail").value(not(containsString("br.com.fretai"))));
    }

    @Test
    @DisplayName("Erro que ninguém previu → 500 no mesmo formato, sem contar o que houve por dentro")
    void erroInesperado() throws Exception {
        UUID id = UUID.randomUUID();
        when(freteService.buscar(eq(id), any())).thenThrow(new NullPointerException("frete.motorista é nulo"));

        // Aqui os filtros estão desligados: o código que o IdDaRequisicaoFilter poria no MDC vem do teste.
        org.slf4j.MDC.put("requestId", "balanceador-1234");
        try {
            mvc.perform(get("/api/fretes/{id}", id))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.requestId").value("balanceador-1234"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Erro do nosso lado"))
                .andExpect(jsonPath("$.detail").value("Algo deu errado do nosso lado. Tente de novo em instantes."));
        } finally {
            org.slf4j.MDC.remove("requestId");
        }
    }
}

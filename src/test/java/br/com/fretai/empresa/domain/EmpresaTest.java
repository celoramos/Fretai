package br.com.fretai.empresa.domain;

import br.com.fretai.support.Fixtures;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Empresa")
class EmpresaTest {

    private static final UUID ADMIN = UUID.randomUUID();

    @Test
    @DisplayName("Guarda o CNPJ sem máscara")
    void normalizaCnpj() {
        Empresa empresa = new Empresa("11.222.333/0001-81", "Cerâmica Paulista Ltda", null,
                TipoEmpresa.EMBARCADOR, "1133334444");

        assertEquals("11222333000181", empresa.getCnpj());
        assertTrue(empresa.isAtiva());
    }

    @Test
    @DisplayName("Recusa CNPJ com dígito verificador errado")
    void recusaCnpjInvalido() {
        assertThrows(IllegalArgumentException.class, () -> new Empresa("11.222.333/0001-82",
                "Cerâmica Paulista Ltda", null, TipoEmpresa.EMBARCADOR, "1133334444"));
    }

    @Test
    @DisplayName("Só o agenciador é marcado como agenciador")
    void agenciador() {
        assertTrue(Fixtures.agenciador().isAgenciador());
        assertFalse(Fixtures.embarcador().isAgenciador());
    }

    @Test
    @DisplayName("Nova entra em análise e só publica depois de aprovada")
    void novaSoPublicaAprovada() {
        Empresa nova = nova();

        assertEquals("Cadastro em análise",
                assertThrows(EmpresaNaoAprovadaException.class, nova::exigirQuePublique).getTitulo());
        nova.aprovar(ADMIN);

        assertDoesNotThrow(nova::exigirQuePublique);
        assertEquals(ADMIN, nova.getAnalisadaPor());
        assertThrows(IllegalStateException.class, () -> nova.recusar(ADMIN, "Mudei de ideia."));
    }

    @Test
    @DisplayName("Recusada diz o motivo e volta para a análise quando pede")
    void recusadaPedeOutraAnalise() {
        Empresa nova = nova();
        assertThrows(IllegalStateException.class, nova::pedirNovaAnalise);

        nova.recusar(ADMIN, "O telefone não é da empresa.");
        assertTrue(assertThrows(EmpresaNaoAprovadaException.class, nova::exigirQuePublique).getMessage()
                .contains("O telefone não é da empresa."));
        nova.pedirNovaAnalise();

        assertEquals(SituacaoEmpresa.EM_ANALISE, nova.getSituacao());
        assertNull(nova.getMotivoRecusa());
        assertNull(nova.getAnalisadaPor());
    }

    private static Empresa nova() {
        return new Empresa(Fixtures.CNPJ_VALIDO, "Cerâmica Paulista Ltda", null, TipoEmpresa.EMBARCADOR, "1133334444");
    }
}

package br.com.fretai.identidade.infra;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.fretai.identidade.domain.ResultadoRosto;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("Verificador facial falso (desenvolvimento e testes)")
class FakeVerificadorFacialTest {

    private static final List<byte[]> QUADROS = List.of(new byte[]{1}, new byte[]{2}, new byte[]{3});

    @Test
    @DisplayName("Por padrão aprova: rosto achado, vivo e parecido")
    void aprovaPorPadrao() {
        ResultadoRosto resultado = new FakeVerificadorFacial(true).conferirComImagem(QUADROS, new byte[]{9});

        assertTrue(resultado.rostoEncontrado());
        assertTrue(resultado.vivo());
        assertEquals(0.99, resultado.similaridade(), 1e-9);
        assertEquals(32, resultado.embedding().length);
    }

    @Test
    @DisplayName("Configurado para reprovar, devolve um rosto que não se parece")
    void reprovaQuandoConfigurado() {
        ResultadoRosto resultado = new FakeVerificadorFacial(false).conferirComEmbedding(QUADROS, new byte[32]);

        assertEquals(0.10, resultado.similaridade(), 1e-9);
    }

    @Test
    void provedor() {
        assertEquals("fake", new FakeVerificadorFacial(true).provedor());
    }
}

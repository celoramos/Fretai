package br.com.fretai.identidade.infra;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import br.com.fretai.support.ServidorHttpFalso;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("Serviço de rosto (uniface): cliente HTTP")
class UnifaceVerificadorFacialTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2, 3};
    /** [1.0f] em float32 little-endian. */
    private static final byte[] UM = {0, 0, (byte) 0x80, 0x3F};

    private final ServidorHttpFalso servidor = new ServidorHttpFalso();
    private final UnifaceVerificadorFacial verificador =
            new UnifaceVerificadorFacial(servidor.url(), "segredo", Duration.ofSeconds(2));

    @AfterEach
    void parar() {
        servidor.close();
    }

    @Test
    @DisplayName("Manda o token no cabeçalho, os três quadros e a foto da CNH")
    void mandaTokenEQuadros() {
        servidor.responder(200, resposta());

        verificador.conferirComImagem(List.of(JPEG, JPEG, JPEG), JPEG);

        assertEquals("POST /v1/conferir", servidor.chamadas().getFirst());
        assertEquals("segredo", servidor.ultimoCabecalho("X-Rosto-Token"));
        String corpo = servidor.ultimoCorpo();
        assertEquals(3, corpo.split("name=\"quadros\"", -1).length - 1);
        assertTrue(corpo.contains("name=\"referencia_imagem\""));
        assertFalse(corpo.contains("name=\"referencia_embedding\""));
    }

    @Test
    @DisplayName("Na saída, manda o rosto do cadastro em base64, não uma imagem")
    void mandaEmbeddingEmBase64() {
        servidor.responder(200, resposta());

        verificador.conferirComEmbedding(List.of(JPEG), UM);

        String corpo = servidor.ultimoCorpo();
        assertTrue(corpo.contains("name=\"referencia_embedding\""));
        assertTrue(corpo.contains("AACAPw=="));
        assertFalse(corpo.contains("name=\"referencia_imagem\""));
    }

    @Test
    @DisplayName("Lê as medidas e o embedding da resposta")
    void leResposta() {
        servidor.responder(200, resposta());

        ResultadoRosto resultado = verificador.conferirComImagem(List.of(JPEG), JPEG);

        assertTrue(resultado.rostoEncontrado());
        assertTrue(resultado.vivo());
        assertEquals(0.97, resultado.confiancaVida(), 1e-9);
        assertEquals(0.62, resultado.similaridade(), 1e-9);
        assertArrayEquals(new byte[]{0, 0, (byte) 0x80, 0x3F, 0, 0, 0, 0}, resultado.embedding());
    }

    @Test
    @DisplayName("Sem rosto: similaridade e embedding vêm nulos")
    void semRosto() {
        servidor.responder(200, """
                {"rostoEncontrado":false,"vivo":false,"confiancaVida":0.0,"similaridade":null,"embedding":null}
                """);

        ResultadoRosto resultado = verificador.conferirComImagem(List.of(JPEG), JPEG);

        assertFalse(resultado.rostoEncontrado());
        assertNull(resultado.similaridade());
        assertNull(resultado.embedding());
    }

    @Test
    @DisplayName("Erro no serviço vira serviço externo indisponível")
    void erroViraIndisponivel() {
        servidor.responder(500, "{}");

        assertThrows(ServicoExternoIndisponivelException.class,
                () -> verificador.conferirComImagem(List.of(JPEG), JPEG));
    }

    @Test
    @DisplayName("Serviço desligado vira serviço externo indisponível")
    void desligadoViraIndisponivel() {
        UnifaceVerificadorFacial desligado =
                new UnifaceVerificadorFacial("http://127.0.0.1:1", "segredo", Duration.ofMillis(500));

        assertThrows(ServicoExternoIndisponivelException.class,
                () -> desligado.conferirComEmbedding(List.of(JPEG), UM));
    }

    @Test
    void provedor() {
        assertEquals("uniface", verificador.provedor());
    }

    private static String resposta() {
        return """
                {"rostoEncontrado":true,"vivo":true,"confiancaVida":0.97,"similaridade":0.62,"embedding":"AACAPwAAAAA="}
                """;
    }
}

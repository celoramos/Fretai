package br.com.fretai.shared.cifra;

import java.util.Base64;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

@DisplayName("Cifra de CPF e chave Pix")
class CifraDeDadosTest {

    private static final String CPF = "52998224725";

    private final CifraDeDados cifra = new CifraDeDados(chave(1));

    @Test
    @DisplayName("Abre de volta o que cifrou, com acento inclusive, e o guardado não mostra o texto")
    void idaEVolta() {
        assertEquals(CPF, cifra.decifrar(cifra.cifrar(CPF, "cpf"), "cpf"));
        assertEquals(CPF, cifra.decifrar(cifra.cifrarPesquisavel(CPF, "cpf"), "cpf"));
        assertEquals("joão@email.com", cifra.decifrar(cifra.cifrar("joão@email.com", "pix"), "pix"));
        String guardado = cifra.cifrarPesquisavel(CPF, "cpf");
        assertFalse(guardado.contains(CPF));
        assertFalse(new String(Base64.getDecoder().decode(guardado.substring(3))).contains(CPF));
    }

    @Test
    @DisplayName("A pesquisável repete para o mesmo texto; a comum, nunca")
    void igualdade() {
        assertEquals(cifra.cifrarPesquisavel(CPF, "cpf"), cifra.cifrarPesquisavel(CPF, "cpf"));
        assertNotEquals(cifra.cifrarPesquisavel(CPF, "cpf"), cifra.cifrarPesquisavel("11144477735", "cpf"));
        assertNotEquals(cifra.cifrar(CPF, "pix"), cifra.cifrar(CPF, "pix"));
    }

    @Test
    @DisplayName("Não abre com outra chave, em outro campo, adulterado ou em claro")
    void naoAbre() {
        String guardado = cifra.cifrar(CPF, "cpf");
        CifraDeDados outra = new CifraDeDados(chave(2));
        char trocado = guardado.charAt(20) == 'A' ? 'B' : 'A';

        assertThrows(IllegalStateException.class, () -> outra.decifrar(guardado, "cpf"));
        assertThrows(IllegalStateException.class, () -> cifra.decifrar(guardado, "pix"));
        assertThrows(IllegalStateException.class,
                () -> cifra.decifrar(guardado.substring(0, 20) + trocado + guardado.substring(21), "cpf"));
        assertThrows(IllegalStateException.class, () -> cifra.decifrar(CPF, "cpf"));
    }

    @Test
    @DisplayName("A chave pesquisável muda junto com a chave: sem ela não dá para testar CPFs contra uma cópia do banco")
    void pesquisavelDependeDaChave() {
        assertNotEquals(cifra.cifrarPesquisavel(CPF, "cpf"), new CifraDeDados(chave(2)).cifrarPesquisavel(CPF, "cpf"));
    }

    @Test
    @DisplayName("Chave torta para a subida, em vez de cifrar com outra coisa")
    void chaveInvalida() {
        assertThrows(IllegalStateException.class, () -> new CifraDeDados("não é base64"));
        assertThrows(IllegalStateException.class, () -> new CifraDeDados("Y3VydGE="));
    }

    static String chave(int semente) {
        byte[] bytes = new byte[32];
        bytes[0] = (byte) semente;
        return Base64.getEncoder().encodeToString(bytes);
    }
}

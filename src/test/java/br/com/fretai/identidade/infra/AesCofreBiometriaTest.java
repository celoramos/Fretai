package br.com.fretai.identidade.infra;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Arrays;
import java.util.Base64;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("Cofre do rosto do cadastro (AES-GCM)")
class AesCofreBiometriaTest {

    private static final byte[] EMBEDDING = {1, 2, 3, 4, 5, 6, 7, 8};

    private final AesCofreBiometria cofre = new AesCofreBiometria(chave((byte) 7));

    @Test
    void cifraEDecifraDeVolta() {
        assertArrayEquals(EMBEDDING, cofre.decifrar(cofre.cifrar(EMBEDDING)));
    }

    @Test
    @DisplayName("Cada cifragem usa um IV novo: o mesmo rosto nunca vira o mesmo texto")
    void cadaCifragemTemIvDiferente() {
        assertNotEquals(cofre.cifrar(EMBEDDING), cofre.cifrar(EMBEDDING));
    }

    @Test
    void chaveErradaNaoDecifra() {
        AesCofreBiometria outro = new AesCofreBiometria(chave((byte) 9));

        assertThrows(IllegalStateException.class, () -> outro.decifrar(cofre.cifrar(EMBEDDING)));
    }

    @Test
    @DisplayName("Sem chave configurada, sobe com uma aleatória")
    void semChaveGeraAleatoria() {
        AesCofreBiometria semChave = new AesCofreBiometria("");

        assertArrayEquals(EMBEDDING, semChave.decifrar(semChave.cifrar(EMBEDDING)));
    }

    @Test
    @DisplayName("Chave que não tem 32 bytes não sobe")
    void chaveDeTamanhoErrado() {
        String curta = Base64.getEncoder().encodeToString(new byte[16]);

        assertThrows(IllegalStateException.class, () -> new AesCofreBiometria(curta));
    }

    private static String chave(byte valor) {
        byte[] bytes = new byte[32];
        Arrays.fill(bytes, valor);
        return Base64.getEncoder().encodeToString(bytes);
    }
}

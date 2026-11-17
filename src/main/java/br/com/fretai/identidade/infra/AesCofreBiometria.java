package br.com.fretai.identidade.infra;

import br.com.fretai.identidade.domain.CofreBiometria;
import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * AES-256-GCM. O texto guardado é base64 de IV (12 bytes) + cifrado + tag: o mesmo rosto nunca vira o mesmo
 * texto, e um texto adulterado não abre. A chave vem de {@code FRETAI_ROSTO_CHAVE} (base64 de 32 bytes).
 */
@Component
public class AesCofreBiometria implements CofreBiometria {

    private static final Logger log = LoggerFactory.getLogger(AesCofreBiometria.class);
    private static final String ALGORITMO = "AES/GCM/NoPadding";
    private static final int TAMANHO_IV = 12;
    private static final int BITS_TAG = 128;

    private final SecretKey chave;
    private final SecureRandom aleatorio = new SecureRandom();

    public AesCofreBiometria(@Value("${fretai.rosto.chave:}") String chaveBase64) {
        byte[] bytes;
        if (chaveBase64 == null || chaveBase64.isBlank()) {
            log.warn("FRETAI_ROSTO_CHAVE não definida: usando uma chave aleatória. A cada reinício, os rostos "
                    + "guardados deixam de abrir e os motoristas refazem o cadastro facial.");
            bytes = new byte[32];
            aleatorio.nextBytes(bytes);
        } else {
            try {
                bytes = Base64.getDecoder().decode(chaveBase64.trim());
            } catch (IllegalArgumentException e) {
                throw new IllegalStateException("FRETAI_ROSTO_CHAVE precisa ser base64 de 32 bytes.", e);
            }
            if (bytes.length != 32) {
                throw new IllegalStateException("FRETAI_ROSTO_CHAVE precisa ser base64 de 32 bytes.");
            }
        }
        this.chave = new SecretKeySpec(bytes, "AES");
    }

    @Override
    public String cifrar(byte[] embedding) {
        try {
            byte[] iv = new byte[TAMANHO_IV];
            aleatorio.nextBytes(iv);
            Cipher cifra = Cipher.getInstance(ALGORITMO);
            cifra.init(Cipher.ENCRYPT_MODE, chave, new GCMParameterSpec(BITS_TAG, iv));
            byte[] cifrado = cifra.doFinal(embedding);
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(iv.length + cifrado.length)
                    .put(iv).put(cifrado).array());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Não deu para cifrar o rosto.", e);
        }
    }

    @Override
    public byte[] decifrar(String cifrado) {
        try {
            byte[] tudo = Base64.getDecoder().decode(cifrado);
            Cipher cifra = Cipher.getInstance(ALGORITMO);
            cifra.init(Cipher.DECRYPT_MODE, chave, new GCMParameterSpec(BITS_TAG, tudo, 0, TAMANHO_IV));
            return cifra.doFinal(tudo, TAMANHO_IV, tudo.length - TAMANHO_IV);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new IllegalStateException(
                    "O rosto guardado não abre com a chave atual (FRETAI_ROSTO_CHAVE mudou?).", e);
        }
    }
}

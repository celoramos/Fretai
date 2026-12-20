package br.com.fretai.shared.cifra;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Cifra os dados pessoais que vão para o banco (AES-256-GCM): quem levar uma cópia dele, ou um backup, não lê CPF nem
 * chave Pix. O guardado é {@code v1:} + base64 de IV (12 bytes) + cifrado + tag. O nome do campo entra na conta: um
 * valor copiado de uma coluna para outra não abre.
 *
 * <p>A chave vem de {@code FRETAI_DADOS_CHAVE} (base64 de 32 bytes) e <b>não pode se perder</b>: sem ela, esses dados
 * não voltam. Em dev e test, sem a variável, vale uma chave fixa do código, que não protege nada; em produção a subida
 * exige a variável (ValidadorConfiguracaoProducao).
 */
@Component
public class CifraDeDados {

    private static final Logger log = LoggerFactory.getLogger(CifraDeDados.class);
    private static final String ALGORITMO = "AES/GCM/NoPadding";
    /** Diz com que formato e chave o valor foi gravado: é por aqui que uma troca de chave futura se orienta. */
    private static final String VERSAO = "v1:";
    private static final int TAMANHO_IV = 12;
    private static final int BITS_TAG = 128;

    private final SecretKey chaveCifra;
    private final SecretKey chaveIv;
    private final SecureRandom aleatorio = new SecureRandom();

    public CifraDeDados(@Value("${fretai.dados.chave:}") String chaveBase64) {
        byte[] mestra = mestra(chaveBase64);
        this.chaveCifra = new SecretKeySpec(hmac(mestra, "cifra"), "AES");
        this.chaveIv = new SecretKeySpec(hmac(mestra, "iv"), "HmacSHA256");
    }

    /** O mesmo texto vira sempre um valor diferente: nem dá para saber que duas linhas são iguais. */
    public String cifrar(String texto, String campo) {
        byte[] iv = new byte[TAMANHO_IV];
        aleatorio.nextBytes(iv);
        return cifrar(texto, campo, iv);
    }

    /**
     * O mesmo texto vira sempre o mesmo valor, para a coluna continuar única e pesquisável por igualdade. O IV sai do
     * próprio texto, por HMAC com uma chave secreta: só se repete quando o texto é o mesmo, então a cifra não enfraquece.
     */
    public String cifrarPesquisavel(String texto, String campo) {
        return cifrar(texto, campo, Arrays.copyOf(hmac(chaveIv.getEncoded(), campo + "|" + texto), TAMANHO_IV));
    }

    public String decifrar(String cifrado, String campo) {
        if (!cifrado.startsWith(VERSAO)) {
            throw new IllegalStateException("O campo " + campo + " tem um valor que não foi cifrado pelo Fretaí.");
        }
        try {
            byte[] tudo = Base64.getDecoder().decode(cifrado.substring(VERSAO.length()));
            Cipher cifra = iniciar(Cipher.DECRYPT_MODE, campo, Arrays.copyOf(tudo, TAMANHO_IV));
            return new String(cifra.doFinal(tudo, TAMANHO_IV, tudo.length - TAMANHO_IV), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new IllegalStateException(
                    "O campo " + campo + " não abre com a chave atual (FRETAI_DADOS_CHAVE mudou?).", e);
        }
    }

    private String cifrar(String texto, String campo, byte[] iv) {
        try {
            byte[] cifrado = iniciar(Cipher.ENCRYPT_MODE, campo, iv).doFinal(texto.getBytes(StandardCharsets.UTF_8));
            return VERSAO + Base64.getEncoder().encodeToString(
                    ByteBuffer.allocate(iv.length + cifrado.length).put(iv).put(cifrado).array());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Não deu para cifrar o campo " + campo + ".", e);
        }
    }

    private Cipher iniciar(int modo, String campo, byte[] iv) throws GeneralSecurityException {
        Cipher cifra = Cipher.getInstance(ALGORITMO);
        cifra.init(modo, chaveCifra, new GCMParameterSpec(BITS_TAG, iv));
        cifra.updateAAD(campo.getBytes(StandardCharsets.UTF_8));
        return cifra;
    }

    private static byte[] mestra(String chaveBase64) {
        if (chaveBase64 == null || chaveBase64.isBlank()) {
            log.warn("FRETAI_DADOS_CHAVE não definida: CPF e chave Pix cifrados com a chave de desenvolvimento, que está no código.");
            return sha256("fretai: chave de desenvolvimento, conhecida de todos");
        }
        byte[] chave;
        try {
            chave = Base64.getDecoder().decode(chaveBase64.trim());
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("FRETAI_DADOS_CHAVE precisa ser base64 de 32 bytes.", e);
        }
        if (chave.length != 32) {
            throw new IllegalStateException("FRETAI_DADOS_CHAVE precisa ser base64 de 32 bytes.");
        }
        return chave;
    }

    private static byte[] sha256(String texto) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(texto.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("SHA-256 indisponível na JVM", e);
        }
    }

    private static byte[] hmac(byte[] chave, String texto) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(chave, "HmacSHA256"));
            return mac.doFinal(texto.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 indisponível na JVM", e);
        }
    }
}

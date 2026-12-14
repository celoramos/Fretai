package br.com.fretai.identidade.domain;

/** Guarda o rosto do cadastro cifrado: no banco, ele nunca fica aberto. */
public interface CofreBiometria {

    String cifrar(byte[] embedding);

    /** @throws IllegalStateException se o texto não abre com a chave atual */
    byte[] decifrar(String cifrado);
}

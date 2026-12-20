package br.com.fretai.shared.cifra;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** Chave Pix cifrada no banco e em claro na entidade. Ninguém procura por ela, então nem a igualdade aparece. */
@Converter
public class ChavePixCifrada implements AttributeConverter<String, String> {

    static final String CAMPO = "chave-pix";

    private final CifraDeDados cifra;

    public ChavePixCifrada(CifraDeDados cifra) {
        this.cifra = cifra;
    }

    @Override
    public String convertToDatabaseColumn(String chave) {
        return chave == null ? null : cifra.cifrar(chave, CAMPO);
    }

    @Override
    public String convertToEntityAttribute(String cifrada) {
        return cifrada == null ? null : cifra.decifrar(cifrada, CAMPO);
    }
}

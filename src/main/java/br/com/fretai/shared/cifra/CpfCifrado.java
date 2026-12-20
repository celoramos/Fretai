package br.com.fretai.shared.cifra;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** CPF cifrado no banco e em claro na entidade. Pesquisável: um CPF continua valendo para uma conta só. */
@Converter
public class CpfCifrado implements AttributeConverter<String, String> {

    static final String CAMPO = "cpf";

    private final CifraDeDados cifra;

    public CpfCifrado(CifraDeDados cifra) {
        this.cifra = cifra;
    }

    @Override
    public String convertToDatabaseColumn(String cpf) {
        return cpf == null ? null : cifra.cifrarPesquisavel(cpf, CAMPO);
    }

    @Override
    public String convertToEntityAttribute(String cifrado) {
        return cifrado == null ? null : cifra.decifrar(cifrado, CAMPO);
    }
}

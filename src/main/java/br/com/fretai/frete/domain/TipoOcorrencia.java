package br.com.fretai.frete.domain;

/** O que aconteceu na estrada. */
public enum TipoOcorrencia {
    QUEBRA("Quebra do veículo"),
    ACIDENTE("Acidente"),
    ROUBO("Roubo ou furto"),
    DIVERGENCIA_NA_ENTREGA("Divergência na entrega"),
    OUTRO("Outro problema");

    private final String rotulo;

    TipoOcorrencia(String rotulo) {
        this.rotulo = rotulo;
    }

    public String rotulo() {
        return rotulo;
    }
}

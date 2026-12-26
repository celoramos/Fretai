package br.com.fretai.pagamento.domain;

/** O que uma cobrança paga. As duas correm separadas: contestar a entrega ou atrasar a estadia não mexe na outra. */
public enum Finalidade {
    /** O valor acordado, com adiantamento e saldo. */
    FRETE,
    /** O tempo parado além das horas livres: vai inteiro para o motorista assim que o Pix cai. */
    ESTADIA
}

package br.com.fretai.pagamento.domain;

/** As duas partes do dinheiro que vão para o motorista. */
public enum Parcela {
    /** Na saída da carga. */
    ADIANTAMENTO,
    /** Depois do canhoto, com a janela de contestação vencida. */
    SALDO
}

package br.com.fretai.pagamento.domain;

/** Cada Pix que pode sair de uma cobrança: as partes do dinheiro do frete e, na outra cobrança, a estadia inteira. */
public enum Parcela {
    /** Na saída da carga. */
    ADIANTAMENTO,
    /** Depois do canhoto, com a janela de contestação vencida. */
    SALDO,
    /** A parte do saldo que volta para quem pagou, quando a contestação procede. */
    DEVOLUCAO,
    /** O tempo parado, inteiro, assim que quem contratou paga. */
    ESTADIA
}

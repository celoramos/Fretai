package br.com.fretai.pagamento.domain;

/** As partes em que o dinheiro do frete se divide na hora de sair. */
public enum Parcela {
    /** Na saída da carga. */
    ADIANTAMENTO,
    /** Depois do canhoto, com a janela de contestação vencida. */
    SALDO,
    /** A parte do saldo que volta para quem pagou, quando a contestação procede. */
    DEVOLUCAO
}

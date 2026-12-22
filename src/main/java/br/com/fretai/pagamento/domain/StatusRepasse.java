package br.com.fretai.pagamento.domain;

public enum StatusRepasse {
    /** Gravado antes de chamar o PSP: o Pix pode ou não ter saído. */
    EM_ENVIO,
    /** O PSP confirmou que recebeu o pedido e deu o id da transferência. Ainda pode falhar no banco do motorista. */
    ENVIADO,
    /** O PSP avisou que o Pix chegou. */
    CONCLUIDO,
    /** O PSP avisou que o Pix não chegou: o dinheiro continua lá, e uma nova tentativa é outro repasse. */
    FALHOU
}

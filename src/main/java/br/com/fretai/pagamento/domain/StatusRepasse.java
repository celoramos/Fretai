package br.com.fretai.pagamento.domain;

public enum StatusRepasse {
    /** Gravado antes de chamar o PSP: o Pix pode ou não ter saído. */
    EM_ENVIO,
    /** O PSP confirmou que recebeu o pedido e deu o id da transferência. */
    ENVIADO
}

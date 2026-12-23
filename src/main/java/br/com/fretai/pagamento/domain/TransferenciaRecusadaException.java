package br.com.fretai.pagamento.domain;

/**
 * O PSP recebeu o pedido e disse não: a chave não existe, falta saldo na conta. Diferente de ele não responder, aqui é
 * certo que o dinheiro não saiu.
 */
public class TransferenciaRecusadaException extends RuntimeException {

    /** @param motivo o que o PSP disse; nulo se ele não disse */
    public TransferenciaRecusadaException(String motivo) {
        super(motivo);
    }
}

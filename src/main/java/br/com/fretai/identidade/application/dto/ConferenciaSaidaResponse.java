package br.com.fretai.identidade.application.dto;

/**
 * Resultado de uma selfie da saída.
 *
 * @param falhaTecnica o serviço de rosto não respondeu; conta como tentativa que não bateu
 */
public record ConferenciaSaidaResponse(boolean aprovada, boolean falhaTecnica, int tentativasRestantes) {
}

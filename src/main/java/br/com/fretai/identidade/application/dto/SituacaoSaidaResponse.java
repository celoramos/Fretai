package br.com.fretai.identidade.application.dto;

/**
 * Como está a conferência do rosto na saída deste frete, para o motorista e para o contratante.
 *
 * @param exigida   o contratante marcou "exigir rosto na saída"
 * @param conferida alguma selfie da saída bateu
 * @param falhou    alguma selfie não bateu (ou o serviço estava fora): o contratante pode liberar na mão
 */
public record SituacaoSaidaResponse(boolean exigida, boolean conferida, boolean falhou, int tentativasRestantes) {
}

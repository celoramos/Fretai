package br.com.fretai.documento.application.dto;

import java.time.LocalDate;

/**
 * @param validoAte a validade impressa no documento. Obrigatória para CNH, CRLV, RNTRC e apólices;
 *                  o comprovante não tem.
 */
public record VerificacaoDocumentoRequest(LocalDate validoAte) {
}

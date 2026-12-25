package br.com.fretai.calendario.application.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * @param adicionalPercentual quanto o dia soma ao valor do frete (13.5 = 13,5%); nulo fora de feriado.
 * @param diaUtil             nem feriado nacional nem domingo (sábado conta como útil para frete).
 */
public record VerificacaoDataResponse(LocalDate data, boolean feriado, String nomeFeriado,
                                      BigDecimal adicionalPercentual, boolean domingo, boolean diaUtil) {
}

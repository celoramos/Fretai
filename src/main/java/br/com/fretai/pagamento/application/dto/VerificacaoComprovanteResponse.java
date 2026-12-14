package br.com.fretai.pagamento.application.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** O que qualquer um vê com o código: confere o papel sem expor o CPF inteiro nem os fretes. */
public record VerificacaoComprovanteResponse(String codigo, String nome, String cpfMascarado, LocalDate periodoInicio,
                                             LocalDate periodoFim, BigDecimal total, int fretes, Instant emitidoEm) {
}

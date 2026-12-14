package br.com.fretai.pagamento.application.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;

/**
 * O comprovante completo, para o motorista imprimir. O banco confere o código em
 * {@link VerificacaoComprovanteResponse}, que mostra só o resumo.
 *
 * @param mediaMensal total dividido por todos os meses do período, inclusive os sem frete
 */
public record ComprovanteRendaResponse(String codigo, String nome, String cpf, LocalDate periodoInicio,
                                       LocalDate periodoFim, BigDecimal total, BigDecimal mediaMensal, int fretes,
                                       List<Mes> meses, List<Linha> linhas, Instant emitidoEm) {

    public record Mes(YearMonth mes, BigDecimal total, int fretes) {
    }

    /** Uma transferência para a chave Pix do motorista. */
    public record Linha(LocalDate data, UUID freteId, String rota, String parcela, BigDecimal valor) {
    }
}

package br.com.fretai.pagamento.application.dto;

import br.com.fretai.pagamento.domain.Pagamento;
import br.com.fretai.pagamento.domain.StatusPagamento;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * @param status        PENDENTE (falta pagar), RETIDO (pago, a caminho do motorista) ou LIBERADO (com o motorista)
 * @param cobrancaId    id da cobrança no PSP
 * @param pixCopiaECola e {@code pixQrCodeBase64}: só enquanto PENDENTE
 */
public record CobrancaEstadiaResponse(UUID id, UUID freteId, StatusPagamento status, BigDecimal valor, String cobrancaId,
                                      String pixCopiaECola, String pixQrCodeBase64, Instant vencimento, Instant pagoEm,
                                      Instant repassadoEm) {

    public static CobrancaEstadiaResponse de(Pagamento p) {
        boolean pendente = p.getStatus() == StatusPagamento.PENDENTE;
        return new CobrancaEstadiaResponse(p.getId(), p.getFrete().getId(), p.getStatus(), p.getValorTotal(),
                p.getCobrancaId(), pendente ? p.getPixCopiaECola() : null, pendente ? p.getPixQrCode() : null,
                p.getVencimento(), p.getPagoEm(), p.getSaldoLiberadoEm());
    }
}

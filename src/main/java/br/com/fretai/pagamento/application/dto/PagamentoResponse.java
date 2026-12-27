package br.com.fretai.pagamento.application.dto;

import br.com.fretai.pagamento.domain.Pagamento;
import br.com.fretai.pagamento.domain.Parcela;
import br.com.fretai.pagamento.domain.StatusPagamento;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * @param valorTotal o frete, que é do motorista: adiantamento + saldo, menos o que uma contestação mandou de volta
 * @param valorCobrado o que quem contratou paga no Pix: o frete mais a taxa do Fretaí
 * @param valorDevolucao o que volta para quem pagou; se o frete volta inteiro, com a taxa
 * @param pixCopiaECola e {@code pixQrCodeBase64}: o que o contratante usa para pagar (só enquanto PENDENTE)
 * @param cobrancaId id da cobrança no PSP (aparece nos webhooks e no painel do PSP)
 * @param saldoLiberavelApos depois do canhoto, quando o saldo sai se ninguém contestar
 */
public record PagamentoResponse(UUID id, UUID freteId, StatusPagamento status, BigDecimal valorTotal,
                                BigDecimal taxa, BigDecimal valorCobrado, BigDecimal valorAdiantamento,
                                BigDecimal valorSaldo, BigDecimal valorDevolucao,
                                String gateway, String cobrancaId,
                                String pixCopiaECola, String pixQrCodeBase64, Instant vencimento, Instant pagoEm,
                                Instant adiantamentoLiberadoEm, Instant saldoLiberavelApos, boolean saldoBloqueado,
                                Instant saldoLiberadoEm, Instant devolvidoEm, Instant estornadoEm) {

    public static PagamentoResponse de(Pagamento p) {
        boolean pendente = p.getStatus() == StatusPagamento.PENDENTE;
        return new PagamentoResponse(p.getId(), p.getFrete().getId(), p.getStatus(), p.getValorTotal(),
                p.getTaxa(), p.getValorCobrado(), p.getValorAdiantamento(), p.getValorSaldo(),
                p.valorDa(Parcela.DEVOLUCAO), p.getGateway(), p.getCobrancaId(),
                pendente ? p.getPixCopiaECola() : null, pendente ? p.getPixQrCode() : null,
                p.getVencimento(), p.getPagoEm(), p.getAdiantamentoLiberadoEm(), p.getSaldoLiberavelApos(),
                p.isSaldoBloqueado(), p.getSaldoLiberadoEm(), p.getDevolvidoEm(), p.getEstornadoEm());
    }
}

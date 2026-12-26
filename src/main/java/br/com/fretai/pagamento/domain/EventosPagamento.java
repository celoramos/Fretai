package br.com.fretai.pagamento.domain;

import java.math.BigDecimal;
import java.util.UUID;

/** Fatos do pagamento que interessam a outros módulos (notificação). */
public final class EventosPagamento {

    private EventosPagamento() {
    }

    public record PagamentoRetido(UUID freteId, BigDecimal valor) {
    }

    public record AdiantamentoLiberado(UUID freteId, BigDecimal valor) {
    }

    public record SaldoLiberado(UUID freteId, BigDecimal valor) {
    }

    /** Quem contratou pagou a estadia: falta mandar ao motorista. */
    public record EstadiaRecebida(UUID pagamentoId) {
    }

    public record EstadiaLiberada(UUID freteId, BigDecimal valor) {
    }

    /** Um administrador decidiu a contestação: quanto do saldo fica com cada parte. */
    public record SaldoDecidido(UUID freteId, BigDecimal paraOMotorista, BigDecimal paraOContratante) {
    }

    /** O Pix desta parcela falhou de novo e de novo: não vai outro até um administrador mandar. */
    public record RepasseParado(UUID freteId, Parcela parcela, BigDecimal valor) {
    }
}

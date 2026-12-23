package br.com.fretai.entrega.domain;

import br.com.fretai.frete.domain.Autor;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Fatos do canhoto que o pagamento e a notificação escutam. */
public final class EventosEntrega {

    private EventosEntrega() {
    }

    /**
     * @param codigoContestacao código em texto puro, só para avisar o recebedor; não é gravado
     */
    public record CanhotoRegistrado(UUID freteId, Instant contestacaoAte, String codigoContestacao) {
    }

    public record EntregaContestada(UUID freteId) {
    }

    /** @param valorMotorista quanto do saldo vai para o motorista; só vem quando a contestação procede */
    public record ContestacaoResolvida(UUID freteId, Canhoto.Resolucao resolucao, BigDecimal valorMotorista, Autor quem) {
    }
}

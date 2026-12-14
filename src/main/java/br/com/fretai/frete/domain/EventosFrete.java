package br.com.fretai.frete.domain;

import java.util.UUID;

/**
 * Fatos do ciclo de vida do frete que outros módulos querem saber (pagamento,
 * notificação), publicados pelos services como eventos do Spring. Assim o
 * módulo de frete não depende de quem escuta.
 */
public final class EventosFrete {

    private EventosFrete() {
    }

    public record FretePublicado(UUID freteId) {
    }

    public record PropostaRecebida(UUID propostaId) {
    }

    public record FreteAceito(UUID freteId) {
    }

    /** A carga saiu: hora de liberar o adiantamento. */
    public record TransporteIniciado(UUID freteId) {
    }

    public record FreteEntregue(UUID freteId) {
    }

    /** Alguém do frete relatou um problema na estrada; o saldo fica guardado até o suporte resolver. */
    public record OcorrenciaAberta(UUID ocorrenciaId) {
    }

    public record OcorrenciaResolvida(UUID ocorrenciaId) {
    }

    /** Há frete de volta saindo perto de onde o motorista vai descarregar. */
    public record RetornoDisponivel(UUID freteId, long quantos) {
    }

    public record FreteCancelado(UUID freteId) {
    }
}

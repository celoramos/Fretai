package br.com.fretai.documento.domain;

import java.time.LocalDate;
import java.util.UUID;

/** O que acontece com os documentos e outros módulos querem saber (o aviso ao motorista, por exemplo). */
public final class EventosDocumento {

    private EventosDocumento() {
    }

    /** O administrador recusou: o motorista precisa saber o motivo e enviar outro. */
    public record DocumentoRecusado(UUID documentoId, UUID motoristaId, TipoDocumento tipo, String motivo) {
    }

    /** Verificado, mas perto de vencer: o motorista renova antes de ficar sem poder negociar. */
    public record DocumentoVencendo(UUID documentoId, UUID motoristaId, TipoDocumento tipo, LocalDate validoAte) {
    }
}

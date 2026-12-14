package br.com.fretai.frete.application;

import br.com.fretai.frete.domain.DocumentosDoMotorista;
import br.com.fretai.shared.exception.RegraNegocioException;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Motorista com documento vencido não propõe, não recebe proposta e não fecha frete. */
@Component
public class DocumentosEmDia {

    private final DocumentosDoMotorista documentos;

    public DocumentosEmDia(DocumentosDoMotorista documentos) {
        this.documentos = documentos;
    }

    /** @param ehOProprio a mensagem fala com o motorista ou com quem quer contratá-lo */
    public void exigir(UUID motoristaId, boolean ehOProprio) {
        List<String> vencidos = documentos.vencidos(motoristaId);
        if (vencidos.isEmpty()) {
            return;
        }
        String lista = String.join(", ", vencidos);
        throw new RegraNegocioException(ehOProprio
                ? "Documento vencido: " + lista + ". Envie um em dia no seu cofre de documentos para voltar a negociar."
                : "Este motorista está com documento vencido (" + lista + ") e não pode fechar frete até regularizar.");
    }
}

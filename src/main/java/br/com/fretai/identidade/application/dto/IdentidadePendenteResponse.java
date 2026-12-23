package br.com.fretai.identidade.application.dto;

import br.com.fretai.identidade.domain.VerificacaoIdentidade;
import br.com.fretai.usuario.domain.Motorista;
import java.time.Instant;
import java.util.UUID;

/**
 * Um cadastro facial na fila do administrador. Nome e CPF são os da conta, para comparar com os da CNH. As notas
 * ajudam a decidir: similaridade nula quer dizer que não achamos rosto na foto da CNH.
 */
public record IdentidadePendenteResponse(UUID id, UUID motoristaId, String nomeMotorista, String cpfMascarado,
                                         boolean rostoBateu, Double similaridade, double confiancaVida,
                                         Instant enviadaEm) {

    public static IdentidadePendenteResponse de(VerificacaoIdentidade v, Motorista motorista, boolean rostoBateu) {
        return new IdentidadePendenteResponse(v.getId(), motorista.getId(), motorista.getNome(),
                motorista.getCpfMascarado(), rostoBateu, v.getSimilaridade(), v.getConfiancaVida(), v.getCriadoEm());
    }
}

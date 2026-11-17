package br.com.fretai.identidade.application.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Um cadastro facial na fila do administrador. As notas ajudam a decidir: similaridade nula quer dizer que não
 * achamos rosto na foto da CNH.
 */
public record IdentidadePendenteResponse(UUID id, UUID motoristaId, String nomeMotorista, Double similaridade,
                                         double confiancaVida, Instant enviadaEm) {
}

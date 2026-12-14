package br.com.fretai.frete.application.dto;

import jakarta.validation.constraints.NotNull;

/** Onde o motorista estava ao marcar a chegada, pelo GPS do celular. */
public record ChegadaRequest(
        @NotNull(message = "Sem a localização do celular não dá para marcar a chegada.") Double latitude,
        @NotNull(message = "Sem a localização do celular não dá para marcar a chegada.") Double longitude) {
}

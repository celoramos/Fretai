package br.com.fretai.identidade.application.dto;

import java.net.URI;
import java.time.Instant;

/** Link temporário para abrir a CNH ou a selfie de um cadastro facial. */
public record LinkResponse(URI url, Instant expiraEm) {
}

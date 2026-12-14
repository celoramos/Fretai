package br.com.fretai.usuario.application.dto;

import br.com.fretai.usuario.domain.CategoriaAntt;
import br.com.fretai.usuario.domain.EnquadramentoFiscal;
import jakarta.validation.constraints.NotNull;

public record RegulatorioMotoristaRequest(
        @NotNull(message = "Informe a categoria do RNTRC: TAC, ETC ou CTC.")
        CategoriaAntt categoriaAntt,
        @NotNull(message = "Informe como você recebe: autônomo, MEI Caminhoneiro ou empresa.")
        EnquadramentoFiscal enquadramentoFiscal) {
}

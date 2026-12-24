package br.com.fretai.frete.application.dto;

import br.com.fretai.precificacao.domain.TipoCargaAntt;
import br.com.fretai.veiculo.domain.TipoVeiculo;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.Set;

/**
 * O que já dá para saber do frete enquanto a empresa preenche o formulário.
 *
 * @param veiculosAceitos vazio ou ausente = qualquer tipo de caminhão
 */
public record PreviaFreteRequest(
        @NotBlank(message = "O CEP da coleta é obrigatório.")
        @Pattern(regexp = "^\\d{5}-?\\d{3}$", message = "CEP da coleta inválido.") String coletaCep,

        @NotBlank(message = "O CEP da entrega é obrigatório.")
        @Pattern(regexp = "^\\d{5}-?\\d{3}$", message = "CEP da entrega inválido.") String entregaCep,

        @NotNull(message = "O tipo de carga ANTT é obrigatório.") TipoCargaAntt tipoCargaAntt,

        Set<TipoVeiculo> veiculosAceitos) {

    public PreviaFreteRequest {
        veiculosAceitos = veiculosAceitos == null ? Set.of() : Set.copyOf(veiculosAceitos);
    }
}

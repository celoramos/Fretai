package br.com.fretai.frete.application.dto;

import br.com.fretai.frete.domain.StatusFrete;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Se o mercado está andando: quantos fretes fecham, em quanto tempo e por praça, e quais estão parados.
 *
 * @param taxaAceite              aceitos ÷ publicados, de 0 a 1; nula sem frete no período
 * @param minutosAteAceiteMediana nula sem aceite no período
 */
public record LiquidezResponse(Instant de, Instant ate, long publicados, long aceitos, long canceladosSemAceite,
                               BigDecimal taxaAceite, Long minutosAteAceiteMediana, Long minutosAteAceiteP90,
                               List<Praca> porPraca, List<Travado> travados) {

    public record Praca(String cidade, String uf, long publicados, long aceitos, BigDecimal taxaAceite) {
    }

    /** @param desde quando entrou na situação; o prazo de entrega, no frete atrasado */
    public record Travado(UUID freteId, StatusFrete status, String motivo, String coleta, String entrega,
                          Instant desde, LocalDate prazoEntrega) {
    }
}

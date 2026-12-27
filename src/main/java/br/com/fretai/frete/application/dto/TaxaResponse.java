package br.com.fretai.frete.application.dto;

import java.math.BigDecimal;

/** @param percentual a taxa do Fretaí para quem está logado, em % do valor do frete; 0 = não paga */
public record TaxaResponse(BigDecimal percentual) {
}

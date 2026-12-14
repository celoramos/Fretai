package br.com.fretai.precificacao.domain;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Se a tabela de piso carregada ainda é a que vale.
 *
 * @param variacaoDiesel  (observado − referência) ÷ referência; 0.0516 = 5,16%. Null sem diesel observado.
 * @param proximaRevisao  data-limite da próxima tabela semestral (20/01 ou 20/07)
 * @param revisaoVencida  passou a data-limite e ninguém carregou tabela nova: confira o site da ANTT
 * @param gatilhoDiesel   o diesel variou 5% ou mais: a ANTT tem de publicar tabela nova
 */
public record SituacaoTabelaPiso(String norma, LocalDate vigenteDesde, BigDecimal dieselReferencia,
                                 BigDecimal dieselObservado, LocalDate dieselObservadoEm, BigDecimal variacaoDiesel,
                                 LocalDate proximaRevisao, boolean revisaoVencida, boolean gatilhoDiesel) {

    public boolean precisaAtualizar() {
        return revisaoVencida || gatilhoDiesel;
    }
}

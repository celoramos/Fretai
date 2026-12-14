package br.com.fretai.frete.domain;

import java.time.Instant;

/** Projeção de um frete para as métricas de liquidez do administrador. */
public interface FreteParaLiquidez {
    Instant getCriadoEm();
    Instant getAceitoEm();
    StatusFrete getStatus();
    String getCidade();
    String getUf();
}

package br.com.fretai.frete.domain;

import java.util.Optional;
import java.util.UUID;

/**
 * Quem contratou ficou devendo o tempo parado de algum frete? O valor está no frete, mas quem sabe se o Pix caiu é o
 * módulo de pagamento; o frete só pergunta, sem depender dele.
 */
public interface EstadiasEmAberto {

    /**
     * @param contratanteId a empresa ou a pessoa física
     * @return o frete mais antigo com estadia por pagar
     */
    Optional<Frete> primeira(UUID contratanteId);
}

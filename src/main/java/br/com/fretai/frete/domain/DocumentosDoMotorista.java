package br.com.fretai.frete.domain;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Os documentos do motorista estão em dia? Quem sabe é o módulo de documentos; o frete só pergunta.
 */
public interface DocumentosDoMotorista {

    /**
     * Documentos que venceram e não têm substituto em dia, já descritos para a mensagem
     * (ex.: "CNH (venceu em 10/12/2026)"). Vazio = pode negociar. Documento nunca enviado não entra:
     * a exigência de envio é outra regra.
     */
    List<String> vencidos(UUID motoristaId);

    /**
     * Tipos verificados e dentro da validade, pelo nome (ex.: "CNH", "APOLICE_RCTRC"). Verificado antes de a
     * validade existir conta como em dia: o administrador conferiu o documento na época.
     */
    Set<String> emDia(UUID motoristaId);
}

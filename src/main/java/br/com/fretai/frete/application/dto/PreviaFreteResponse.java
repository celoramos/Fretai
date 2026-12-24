package br.com.fretai.frete.application.dto;

import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.precificacao.domain.PisoMinimo;
import br.com.fretai.rota.domain.Rota;
import java.math.BigDecimal;

/**
 * Rota, distância e piso de um frete que ainda não existe. Distância e piso vêm nulos quando o mapa não acha
 * um dos CEPs; o piso, também quando a tabela não tem aquela combinação de carga e eixos.
 *
 * @param distanciaEstimada     true = linha reta corrigida, e não a estrada
 * @param coeficientesDeExemplo true = a tabela da ANTT não foi preenchida e o piso não vale nada
 */
public record PreviaFreteResponse(Ponta coleta, Ponta entrega, BigDecimal distanciaKm, Boolean distanciaEstimada,
                                  BigDecimal pisoMinimo, Integer eixosConsiderados, Boolean coeficientesDeExemplo) {

    public record Ponta(String cidade, String uf) {
        static Ponta de(Endereco e) {
            return new Ponta(e.localidade(), e.uf());
        }
    }

    public static PreviaFreteResponse de(Endereco coleta, Endereco entrega, Rota rota, PisoMinimo piso) {
        return new PreviaFreteResponse(Ponta.de(coleta), Ponta.de(entrega),
                rota == null ? null : rota.distanciaKm(), rota == null ? null : rota.estimada(),
                piso == null ? null : piso.valor(), piso == null ? null : piso.numeroEixos(),
                piso == null ? null : piso.coeficientesDeExemplo());
    }
}

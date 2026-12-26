package br.com.fretai.usuario.application.dto;

import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.CategoriaAntt;
import br.com.fretai.usuario.domain.CategoriaVeiculo;
import br.com.fretai.usuario.domain.EnquadramentoFiscal;
import java.time.Instant;
import java.util.UUID;

/**
 * @param temChavePix a chave em si não aparece: só o motorista e o PSP precisam dela
 * @param temSenha    a conta entra com senha? Diz ao app como pedir a confirmação (senha ou Google)
 * @param baseCep     onde ele costuma pegar carga: a busca abre aqui; nulo sem base ou com base pelo GPS
 */
public record MotoristaResponse(UUID id, String nome, String email, String telefone,
                                CategoriaVeiculo tipoVeiculo, String placa, boolean aceitaFeriado,
                                boolean temChavePix, boolean temSenha, Instant criadoEm,
                                CategoriaAntt categoriaAntt, EnquadramentoFiscal enquadramentoFiscal,
                                String baseCep, Integer raioInteresseKm) {

    public static MotoristaResponse de(Motorista motorista) {
        return new MotoristaResponse(motorista.getId(), motorista.getNome(), motorista.getEmail(),
                motorista.getTelefone(), motorista.getTipoVeiculo(), motorista.getPlaca(),
                motorista.isAceitaFeriado(), motorista.getChavePix() != null, motorista.temSenha(),
                motorista.getCriadoEm(), motorista.getCategoriaAntt(), motorista.getEnquadramentoFiscal(),
                motorista.getBaseCep(), motorista.getRaioInteresseKm());
    }

    /** Para quem só lista: telefone e e-mail saem pelo contato do frete, depois do aceite; o jeito de entrar também não. */
    public MotoristaResponse semContato() {
        return new MotoristaResponse(id, nome, null, null, tipoVeiculo, placa, aceitaFeriado, temChavePix, false, criadoEm,
                categoriaAntt, enquadramentoFiscal, null, null);
    }
}

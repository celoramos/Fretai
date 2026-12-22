package br.com.fretai.pagamento.application.dto;

import br.com.fretai.frete.domain.EnderecoFrete;
import br.com.fretai.pagamento.domain.Pagamento;
import br.com.fretai.pagamento.domain.Parcela;
import br.com.fretai.pagamento.domain.Repasse;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Um Pix parado, para o administrador. A chave não vai: ela pode ser o CPF ou o telefone, e para reenviar basta saber
 * se o motorista já trocou.
 *
 * @param motivo       o que o PSP disse na última falha; pode ser nulo
 * @param chaveTrocada a chave de hoje é outra, diferente da que falhou
 */
public record RepasseParadoResponse(UUID id, UUID freteId, String coleta, String entrega, String motorista,
                                    String telefoneMotorista, Parcela parcela, BigDecimal valor, int tentativas,
                                    String motivo, Instant ultimaTentativaEm, boolean chaveTrocada) {

    public static RepasseParadoResponse de(Repasse r) {
        Pagamento p = r.getPagamento();
        return new RepasseParadoResponse(r.getId(), p.getFrete().getId(), cidade(p.getFrete().getPontoColeta()),
                cidade(p.getFrete().getPontoEntrega()), p.getMotorista().getNome(), p.getMotorista().getTelefone(),
                r.getParcela(), r.getValor(), r.getTentativa(), r.getMotivoFalha(), r.getTentadoEm(),
                p.motoristaTrocouAChave());
    }

    private static String cidade(EnderecoFrete ponto) {
        return ponto.getCidade() + "/" + ponto.getUf();
    }
}

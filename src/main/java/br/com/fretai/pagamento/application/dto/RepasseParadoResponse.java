package br.com.fretai.pagamento.application.dto;

import br.com.fretai.frete.domain.EnderecoFrete;
import br.com.fretai.frete.domain.Frete;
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
public record RepasseParadoResponse(UUID id, UUID freteId, String coleta, String entrega, String destinatario,
                                    String telefone, Parcela parcela, BigDecimal valor, int tentativas,
                                    String motivo, Instant ultimaTentativaEm, boolean chaveTrocada) {

    public static RepasseParadoResponse de(Repasse r) {
        Pagamento p = r.getPagamento();
        Frete f = p.getFrete();
        boolean devolucao = r.getParcela() == Parcela.DEVOLUCAO;
        return new RepasseParadoResponse(r.getId(), f.getId(), cidade(f.getPontoColeta()), cidade(f.getPontoEntrega()),
                devolucao ? contratante(f) : p.getMotorista().getNome(),
                devolucao ? telefoneDoContratante(f) : p.getMotorista().getTelefone(),
                r.getParcela(), r.getValor(), r.getTentativa(), r.getMotivoFalha(), r.getTentadoEm(),
                !devolucao && p.motoristaTrocouAChave());
    }

    private static String contratante(Frete f) {
        return f.getEmpresa() != null ? f.getEmpresa().getRazaoSocial() : f.getCliente().getNome();
    }

    private static String telefoneDoContratante(Frete f) {
        return f.getEmpresa() != null ? f.getEmpresa().getTelefone() : f.getCliente().getTelefone();
    }

    private static String cidade(EnderecoFrete ponto) {
        return ponto.getCidade() + "/" + ponto.getUf();
    }
}

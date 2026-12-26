package br.com.fretai.pagamento.application;

import br.com.fretai.frete.domain.GarantiaDoFrete;
import br.com.fretai.pagamento.domain.Finalidade;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import br.com.fretai.pagamento.domain.StatusPagamento;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Cobrança em curso é qualquer uma que não foi estornada: é dela que o saldo ainda vai sair. */
@Component
class GarantiaDoPagamento implements GarantiaDoFrete {

    private final PagamentoRepository pagamentoRepository;

    private final boolean exigirPix;

    /** @param exigirPix desligado só nos testes que não são sobre pagamento */
    GarantiaDoPagamento(PagamentoRepository pagamentoRepository,
                        @Value("${fretai.pagamento.exigir-pix-na-saida}") boolean exigirPix) {
        this.pagamentoRepository = pagamentoRepository;
        this.exigirPix = exigirPix;
    }

    @Override
    @Transactional(readOnly = true)
    public boolean dependeDoCanhoto(UUID freteId) {
        return pagamentoRepository.existsByFreteIdAndFinalidadeAndStatusNot(freteId, Finalidade.FRETE,
                StatusPagamento.ESTORNADO);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean pixGarantido(UUID freteId) {
        return !exigirPix || pagamentoRepository.existsByFreteIdAndFinalidadeAndStatus(freteId, Finalidade.FRETE,
                StatusPagamento.RETIDO);
    }
}

package br.com.fretai.pagamento.application;

import br.com.fretai.frete.domain.EstadiasEmAberto;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Só o Pix pago quita: uma cobrança gerada e esquecida continua sendo dívida. */
@Component
class EstadiasNaoPagas implements EstadiasEmAberto {

    private final PagamentoRepository pagamentoRepository;

    EstadiasNaoPagas(PagamentoRepository pagamentoRepository) {
        this.pagamentoRepository = pagamentoRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Frete> primeira(UUID contratanteId) {
        return pagamentoRepository.comEstadiaPorPagar(contratanteId, Limit.of(1)).stream().findFirst();
    }
}

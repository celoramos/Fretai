package br.com.fretai.frete.application;

import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.domain.PendenciasDaConta;
import java.util.List;
import java.util.Optional;
import org.springframework.core.annotation.Order;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Quem publicou ou aceitou um frete não some com ele no meio. Vem antes do dinheiro, que depende do frete terminar. */
@Component
@Order(1)
class FretesEmAberto implements PendenciasDaConta {

    private static final List<StatusFrete> ENCERRADOS = List.of(StatusFrete.PAGO, StatusFrete.CANCELADO);

    private final FreteRepository freteRepository;

    FretesEmAberto(FreteRepository freteRepository) {
        this.freteRepository = freteRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<String> primeira(UsuarioLogado dono) {
        return freteRepository.deQuemForaDe(dono.id(), dono.empresaId(), ENCERRADOS, Limit.of(1)).stream().findFirst()
                .map(f -> "Você tem um frete em aberto, " + f.getPontoColeta().getCidade() + " → "
                        + f.getPontoEntrega().getCidade() + ". Espere terminar ou cancele, e aí feche a conta.");
    }
}

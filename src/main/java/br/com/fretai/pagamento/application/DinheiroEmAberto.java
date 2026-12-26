package br.com.fretai.pagamento.application;

import br.com.fretai.frete.application.EstadiaEmAbertoException;
import br.com.fretai.frete.domain.EstadiasEmAberto;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.domain.PendenciasDaConta;
import java.util.Optional;
import java.util.UUID;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Dinheiro que ainda vai mudar de mãos depois que o frete termina. A estadia que ninguém pagou só segura quem deve: se
 * segurasse também o motorista, a conta dele dependeria do outro lado. O Pix dela, se cair depois, vai para a chave dele.
 */
@Component
@Order(2)
class DinheiroEmAberto implements PendenciasDaConta {

    private final PagamentoRepository pagamentoRepository;
    private final EstadiasEmAberto estadias;

    DinheiroEmAberto(PagamentoRepository pagamentoRepository, EstadiasEmAberto estadias) {
        this.pagamentoRepository = pagamentoRepository;
        this.estadias = estadias;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<String> primeira(UsuarioLogado dono) {
        if (dono.papel() == Papel.MOTORISTA) {
            return pagamentoRepository.aCaminhoDoMotorista(dono.id())
                    ? Optional.of("Tem dinheiro de frete a caminho da sua conta. Espere o Pix cair, e aí feche a conta.")
                    : Optional.empty();
        }
        UUID contratanteId = dono.empresaId() != null ? dono.empresaId() : dono.id();
        return estadias.primeira(contratanteId)
                .map(devido -> EstadiaEmAbertoException.divida(devido) + " Pague o Pix dela, e aí feche a conta.")
                .or(() -> pagamentoRepository.voltandoAoContratante(contratanteId)
                        ? Optional.of("Tem dinheiro voltando para você. Espere o Pix cair, e aí feche a conta.")
                        : Optional.empty());
    }
}

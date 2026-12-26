package br.com.fretai.usuario.application;

import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.seguranca.ConfirmadorIdentidade;
import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.application.dto.EncerrarContaRequest;
import br.com.fretai.usuario.domain.ContaDaEmpresaEncerrada;
import br.com.fretai.usuario.domain.PendenciasDaConta;
import br.com.fretai.usuario.domain.Usuario;
import br.com.fretai.usuario.domain.UsuarioRepository;
import java.util.List;
import java.util.Optional;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * A pessoa fecha a própria conta. Ela sai de todos os aparelhos e some das listas; o histórico dos fretes e dos
 * pagamentos fica, porque o outro lado também precisa dele.
 */
@Service
public class EncerramentoConta {

    private final UsuarioRepository usuarioRepository;
    private final UsuarioService usuarioService;
    private final ConfirmadorIdentidade confirmador;
    private final List<PendenciasDaConta> pendencias;
    private final ApplicationEventPublisher eventos;
    private final TransactionTemplate transacao;

    public EncerramentoConta(UsuarioRepository usuarioRepository, UsuarioService usuarioService,
                             ConfirmadorIdentidade confirmador, List<PendenciasDaConta> pendencias,
                             ApplicationEventPublisher eventos, PlatformTransactionManager transacoes) {
        this.usuarioRepository = usuarioRepository;
        this.usuarioService = usuarioService;
        this.confirmador = confirmador;
        this.pendencias = pendencias;
        this.eventos = eventos;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Sem transação aqui: conferir a conta Google pode ir à internet. */
    public void encerrar(UsuarioLogado quem, EncerrarContaRequest request) {
        confirmador.confirmar(quem.id(), request.senhaAtual(), request.credencialGoogle());
        transacao.executeWithoutResult(t -> {
            pendencias.stream().map(p -> p.primeira(quem)).flatMap(Optional::stream).findFirst()
                    .ifPresent(pendencia -> {
                        throw new ContaComPendenciaException(pendencia);
                    });
            desativar(quem);
        });
    }

    private void desativar(UsuarioLogado quem) {
        if (quem.papel() == Papel.MOTORISTA) {
            usuarioService.desativarMotorista(quem.id());
            return;
        }
        usuarioRepository.findById(quem.id()).filter(Usuario::isAtivo)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Conta não encontrada."))
                .desativar();
        if (quem.empresaId() != null) {
            eventos.publishEvent(new ContaDaEmpresaEncerrada(quem.empresaId()));
        }
    }
}

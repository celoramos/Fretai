package br.com.fretai.auth.application;

import br.com.fretai.shared.exception.CredenciaisInvalidasException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.ConfirmadorIdentidade;
import br.com.fretai.shared.seguranca.VerificadorGoogle;
import br.com.fretai.usuario.domain.Usuario;
import br.com.fretai.usuario.domain.UsuarioRepository;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Confere a prova de identidade com o mesmo limite de tentativas do login: sem ele, quem roubou a sessão
 * chutaria a senha por aqui, onde o limitador do login não alcança.
 */
@Service
class ConfirmacaoDeIdentidade implements ConfirmadorIdentidade {

    private final UsuarioRepository usuarioRepository;
    private final PasswordEncoder passwordEncoder;
    private final VerificadorGoogle verificadorGoogle;
    private final LimitadorTentativas limitador;

    ConfirmacaoDeIdentidade(UsuarioRepository usuarioRepository, PasswordEncoder passwordEncoder,
                            VerificadorGoogle verificadorGoogle, LimitadorTentativas limitador) {
        this.usuarioRepository = usuarioRepository;
        this.passwordEncoder = passwordEncoder;
        this.verificadorGoogle = verificadorGoogle;
        this.limitador = limitador;
    }

    @Override
    @Transactional(readOnly = true)
    public void confirmar(UUID usuarioId, String senhaAtual, String credencialGoogle) {
        String chave = "confirmar|" + usuarioId;
        limitador.verificar(chave);
        Usuario usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Conta não encontrada."));
        boolean confere = usuario.temSenha()
                ? usuario.confereSenha(senhaAtual, passwordEncoder)
                : confereGoogle(usuario, credencialGoogle);
        if (!confere) {
            limitador.registrarFalha(chave);
            throw new RegraNegocioException(usuario.temSenha()
                    ? "A senha não confere."
                    : "Confirme com a mesma conta Google que você usa para entrar.");
        }
        limitador.registrarSucesso(chave);
    }

    /** Credencial vencida ou inválida conta como prova que não confere, não como sessão caída (401). */
    private boolean confereGoogle(Usuario usuario, String credencial) {
        if (credencial == null || credencial.isBlank()) {
            return false;
        }
        try {
            return usuario.ehContaGoogle(verificadorGoogle.verificar(credencial).sub());
        } catch (CredenciaisInvalidasException e) {
            return false;
        }
    }
}

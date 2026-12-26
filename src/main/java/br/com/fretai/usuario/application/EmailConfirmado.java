package br.com.fretai.usuario.application;

import br.com.fretai.usuario.domain.Usuario;
import br.com.fretai.usuario.domain.UsuarioRepository;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Quem pede, publica ou fecha um frete precisa ter confirmado o e-mail: é por ele que a pessoa recupera a conta onde o
 * dinheiro vai estar. Entrar e olhar não pede: o cadastro não fica parado porque o e-mail demorou.
 */
@Component
public class EmailConfirmado {

    private final UsuarioRepository usuarioRepository;
    private final boolean exigir;

    public EmailConfirmado(UsuarioRepository usuarioRepository,
                           @Value("${fretai.email.exigir-confirmacao:true}") boolean exigir) {
        this.usuarioRepository = usuarioRepository;
        this.exigir = exigir;
    }

    @Transactional(readOnly = true)
    public void exigir(UUID usuarioId) {
        if (exigir && !usuarioRepository.findById(usuarioId).map(Usuario::emailConfirmado).orElse(false)) {
            throw new EmailNaoConfirmadoException();
        }
    }
}

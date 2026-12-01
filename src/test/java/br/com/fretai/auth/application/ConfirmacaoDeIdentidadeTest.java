package br.com.fretai.auth.application;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.fretai.shared.exception.CredenciaisInvalidasException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.IdentidadeGoogle;
import br.com.fretai.shared.seguranca.VerificadorGoogle;
import br.com.fretai.usuario.domain.CategoriaVeiculo;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.UsuarioRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.crypto.password.NoOpPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("Confirmar a identidade antes de mexer no dinheiro")
class ConfirmacaoDeIdentidadeTest {

    @Mock private UsuarioRepository usuarioRepository;
    @Mock private VerificadorGoogle verificadorGoogle;
    @Mock private LimitadorTentativas limitador;

    private ConfirmacaoDeIdentidade confirmacao;
    private final UUID id = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        confirmacao = new ConfirmacaoDeIdentidade(usuarioRepository, NoOpPasswordEncoder.getInstance(), verificadorGoogle, limitador);
    }

    private Motorista conta(String senhaHash, String googleSub) {
        Motorista m = new Motorista("11144477735", "João", "joao@gmail.com", senhaHash, "11988887777",
                CategoriaVeiculo.CAMINHAO, "ABC1D23");
        ReflectionTestUtils.setField(m, "id", id);
        if (googleSub != null) {
            m.vincularGoogle(googleSub);
        }
        when(usuarioRepository.findById(id)).thenReturn(Optional.of(m));
        return m;
    }

    @Test
    @DisplayName("Conta com senha: confere com a senha, e a falha conta no limite de tentativas")
    void contaComSenha() {
        conta("senhaForte1", null);

        assertDoesNotThrow(() -> confirmacao.confirmar(id, "senhaForte1", null));
        RegraNegocioException erro = assertThrows(RegraNegocioException.class, () -> confirmacao.confirmar(id, "chute", null));
        assertEquals("A senha não confere.", erro.getMessage());
        verify(limitador).registrarFalha("confirmar|" + id);
    }

    @Test
    @DisplayName("Conta só com Google: confere com uma credencial nova da mesma conta Google")
    void contaSoComGoogle() {
        conta(null, "sub-dono");
        when(verificadorGoogle.verificar("credencial-dono")).thenReturn(new IdentidadeGoogle("sub-dono", "joao@gmail.com", "João"));
        when(verificadorGoogle.verificar("credencial-outro")).thenReturn(new IdentidadeGoogle("sub-outro", "outro@gmail.com", "Outro"));
        when(verificadorGoogle.verificar("vencida")).thenThrow(new CredenciaisInvalidasException("vencida"));

        assertDoesNotThrow(() -> confirmacao.confirmar(id, null, "credencial-dono"));
        assertThrows(RegraNegocioException.class, () -> confirmacao.confirmar(id, null, "credencial-outro"));
        assertThrows(RegraNegocioException.class, () -> confirmacao.confirmar(id, null, "vencida"),
                "credencial vencida é prova que não confere (422), não sessão caída (401)");
        assertThrows(RegraNegocioException.class, () -> confirmacao.confirmar(id, "qualquer-senha", null),
                "conta sem senha não confirma com senha");
    }
}

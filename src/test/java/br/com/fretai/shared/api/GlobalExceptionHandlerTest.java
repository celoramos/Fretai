package br.com.fretai.shared.api;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.shared.exception.ConflitoException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.support.Fixtures;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ProblemDetail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

@DisplayName("Os avisos de erro falam com quem usa o app, sem termo de sistema")
class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler tratador = new GlobalExceptionHandler();

    @Test
    @DisplayName("Os títulos que a pessoa mais vê são frases comuns")
    void titulosComuns() {
        assertThat(tratador.regraNegocio(new RegraNegocioException("Motivo."))).extracting(ProblemDetail::getTitle)
                .isEqualTo("Não deu para continuar");
        assertThat(tratador.transicaoInvalida(new IllegalStateException("Motivo."))).extracting(ProblemDetail::getTitle)
                .isEqualTo("Não dá para fazer isso agora");
        assertThat(tratador.conflito(new ConflitoException("Motivo."))).extracting(ProblemDetail::getTitle)
                .isEqualTo("Já está registrado");
        assertThat(tratador.naoEncontrado(new RecursoNaoEncontradoException("Motivo."))).extracting(ProblemDetail::getTitle)
                .isEqualTo("Não encontramos isso");
    }

    @Test
    @DisplayName("Frete na etapa errada: a mensagem não traz o nome interno do status")
    void semNomeDeStatus() {
        Frete frete = Fixtures.fretePublicado(Fixtures.embarcador());

        IllegalStateException erro = catchThrowableOfType(IllegalStateException.class, () -> frete.concluir(null));

        assertThat(erro).hasMessage("Para concluir a entrega, a carga deve estar em trânsito.");
    }
}

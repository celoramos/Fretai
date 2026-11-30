package br.com.fretai.auth.infra;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/** O link de senha nova só vai para o log em dev ou test. Antes, bastava o e-mail estar desligado. */
class LogCorreioSenhaProfileTest {

    private final ApplicationContextRunner contexto = new ApplicationContextRunner()
            .withUserConfiguration(LogCorreioSenha.class);

    @Test
    void semProfileOLinkNaoVaiParaOLog() {
        contexto.withPropertyValues("fretai.email.habilitado=false")
                .run(ctx -> assertThat(ctx).doesNotHaveBean(LogCorreioSenha.class));
    }

    @Test
    void emDevOLinkVaiParaOLog() {
        contexto.withPropertyValues("spring.profiles.active=dev")
                .run(ctx -> assertThat(ctx).hasSingleBean(LogCorreioSenha.class));
    }
}

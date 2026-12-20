package br.com.fretai.shared.infra;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * Antes, sem profile e sem variáveis, a aplicação subia calada com o PSP falso, o rosto falso e o link de
 * senha no log. Agora, fora de dev e test, ela recusa a subida e diz o que falta.
 */
class ValidadorConfiguracaoProducaoTest {

    /** Produção completa: cada teste tira ou estraga uma peça. */
    private static final String[] PRODUCAO = {
            "spring.profiles.active=asaas",
            "fretai.rosto.provedor=uniface",
            "fretai.rosto.chave=Y2hhdmUtZGUtdGVzdGUtY29tLTMyLWJ5dGVzLW9rISE=",
            "fretai.dados.chave=Y2hhdmUtZGUtdGVzdGUtY29tLTMyLWJ5dGVzLW9rISE=",
            "fretai.email.habilitado=true",
            "fretai.jwt.segredo=segredo-de-teste-com-mais-de-32-bytes-ok",
            "fretai.arquivos.segredo=segredo-dos-links-com-mais-de-32-bytes",
            "spring.datasource.password=senha-propria-do-banco",
            "fretai.rosto.token=token-do-servico-de-rosto",
            "fretai.pagamento.asaas.webhook-token=token-do-webhook-com-mais-de-32-chars",
            "fretai.front.url=https://app.fretai.com.br",
            "fretai.arquivos.local.url-base=https://api.fretai.com.br",
    };

    private final ApplicationContextRunner contexto = new ApplicationContextRunner()
            .withUserConfiguration(ValidadorConfiguracaoProducao.class);

    @Test
    void semNadaConfiguradoNaoSobeEListaTudoQueFalta() {
        contexto.run(ctx -> {
            assertThat(ctx).hasFailed();
            assertThat(ctx).getFailure().hasMessageContainingAll(
                    "SPRING_PROFILES_ACTIVE=asaas", "FRETAI_ROSTO_PROVEDOR=uniface", "FRETAI_ROSTO_CHAVE",
                    "FRETAI_EMAIL_HABILITADO=true", "FRETAI_JWT_SEGREDO", "FRETAI_ARQUIVOS_SEGREDO", "DB_PASSWORD");
        });
    }

    @Test
    void comAProducaoCompletaSobe() {
        contexto.withPropertyValues(PRODUCAO).run(ctx -> assertThat(ctx).hasNotFailed());
    }

    @Test
    void semOProfileAsaasNaoSobe() {
        contexto.withPropertyValues(sem("spring.profiles.active")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("SPRING_PROFILES_ACTIVE=asaas"));
    }

    @Test
    void comORostoFalsoNaoSobe() {
        contexto.withPropertyValues(trocando("fretai.rosto.provedor=fake")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_ROSTO_PROVEDOR=uniface"));
    }

    @Test
    void comOEmailDesligadoNaoSobe() {
        contexto.withPropertyValues(trocando("fretai.email.habilitado=false")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_EMAIL_HABILITADO=true"));
    }

    @Test
    void semAChaveDosDadosPessoaisNaoSobe() {
        contexto.withPropertyValues(sem("fretai.dados.chave")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_DADOS_CHAVE"));
        contexto.withPropertyValues(trocando("fretai.dados.chave=Y3VydGE=")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_DADOS_CHAVE"));
    }

    @Test
    void comASenhaPadraoDoBancoNaoSobe() {
        contexto.withPropertyValues(trocando("spring.datasource.password=fretai")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("DB_PASSWORD"));
    }

    @Test
    void comArquivosNoS3NaoExigeOSegredoDosLinksLocais() {
        contexto.withPropertyValues(sem("fretai.arquivos.segredo")).withPropertyValues("fretai.arquivos.provedor=s3")
                .run(ctx -> assertThat(ctx).hasNotFailed());
    }

    @Test
    void comSegredosCurtosNaoSobe() {
        contexto.withPropertyValues(trocando("fretai.arquivos.segredo=curto")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_ARQUIVOS_SEGREDO"));
        contexto.withPropertyValues(trocando("fretai.pagamento.asaas.webhook-token=token-fraco")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("ASAAS_WEBHOOK_TOKEN"));
        contexto.withPropertyValues(trocando("fretai.jwt.segredo=curto")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_JWT_SEGREDO"));
    }

    @Test
    void comChaveDaBiometriaQueNaoTem32BytesNaoSobe() {
        contexto.withPropertyValues(trocando("fretai.rosto.chave=bm9wZQ==")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_ROSTO_CHAVE"));
        contexto.withPropertyValues(trocando("fretai.rosto.chave=isto não é base64")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_ROSTO_CHAVE"));
    }

    @Test
    void semTokenDoServicoDeRostoNaoSobe() {
        contexto.withPropertyValues(sem("fretai.rosto.token")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_ROSTO_TOKEN"));
    }

    @Test
    void semHttpsNosEnderecosPublicosNaoSobe() {
        contexto.withPropertyValues(trocando("fretai.front.url=http://localhost:5173")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_URL_FRONT"));
        contexto.withPropertyValues(trocando("fretai.arquivos.local.url-base=http://api.fretai.com.br")).run(ctx ->
                assertThat(ctx).getFailure().hasMessageContaining("FRETAI_URL_PUBLICA"));
    }

    @Test
    void noProfileDevNaoConfere() {
        contexto.withPropertyValues("spring.profiles.active=dev").run(ctx -> assertThat(ctx).hasNotFailed());
    }

    private static String[] sem(String chave) {
        return Arrays.stream(PRODUCAO).filter(p -> !p.startsWith(chave + "=")).toArray(String[]::new);
    }

    private static String[] trocando(String par) {
        String chave = par.substring(0, par.indexOf('='));
        return Stream.concat(Arrays.stream(sem(chave)), Stream.of(par)).toArray(String[]::new);
    }
}

package br.com.fretai.shared.infra;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.fretai.identidade.infra.FakeVerificadorFacial;
import br.com.fretai.pagamento.infra.FakeGatewayPagamento;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import tools.jackson.databind.json.JsonMapper;

/**
 * O PSP falso e o verificador facial falso só existem quando pedidos (profiles dev ou test). Antes, o PSP
 * valia em todo profile que não fosse "asaas" e o rosto falso valia com a propriedade ausente.
 */
class SubstitutosDeDesenvolvimentoTest {

    private final ApplicationContextRunner contexto = new ApplicationContextRunner()
            .withBean(JsonMapper.class, () -> JsonMapper.builder().build())
            .withPropertyValues("fretai.pagamento.fake.webhook-token=token-de-teste")
            .withUserConfiguration(FakeGatewayPagamento.class, FakeVerificadorFacial.class);

    @Test
    void semProfileNaoHaPspNemRostoFalsos() {
        contexto.run(ctx -> {
            assertThat(ctx).doesNotHaveBean(FakeGatewayPagamento.class);
            assertThat(ctx).doesNotHaveBean(FakeVerificadorFacial.class);
        });
    }

    @Test
    void comOProfileAsaasNaoHaPspFalso() {
        contexto.withPropertyValues("spring.profiles.active=asaas")
                .run(ctx -> assertThat(ctx).doesNotHaveBean(FakeGatewayPagamento.class));
    }

    @Test
    void emDevOsSubstitutosExistem() {
        contexto.withPropertyValues("spring.profiles.active=dev").run(ctx -> {
            assertThat(ctx).hasSingleBean(FakeGatewayPagamento.class);
            assertThat(ctx).hasSingleBean(FakeVerificadorFacial.class);
        });
    }

    @Test
    void devComAsaasUsaSoOPspReal() {
        contexto.withPropertyValues("spring.profiles.active=dev,asaas")
                .run(ctx -> assertThat(ctx).doesNotHaveBean(FakeGatewayPagamento.class));
    }
}

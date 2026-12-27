package br.com.fretai.frete.application;

import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.support.Fixtures;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("Taxa do Fretaí: o percentual da configuração")
class TaxaDoServicoTest {

    @Test
    @DisplayName("Sem número definido, ninguém paga taxa")
    void semNumero() {
        TaxaDoServico taxa = new TaxaDoServico("", " ");

        assertThat(taxa.de(Fixtures.fretePublicado(Fixtures.embarcador()))).isEqualByComparingTo("0");
        assertThat(taxa.de(Fixtures.fretePendente())).isEqualByComparingTo("0");
    }

    @Test
    @DisplayName("Empresa e pessoa física têm cada uma a sua; o motorista não paga")
    void cadaUmComASua() {
        TaxaDoServico taxa = new TaxaDoServico("2.5", "15");

        assertThat(taxa.de(Fixtures.fretePublicado(Fixtures.embarcador()))).isEqualByComparingTo("2.5");
        assertThat(taxa.de(Fixtures.fretePendente())).isEqualByComparingTo("15");
        assertThat(taxa.de(quem(Papel.EMPRESA))).isEqualByComparingTo("2.5");
        assertThat(taxa.de(quem(Papel.CLIENTE))).isEqualByComparingTo("15");
        assertThat(taxa.de(quem(Papel.MOTORISTA))).isEqualTo(BigDecimal.ZERO);
    }

    @ParameterizedTest
    @ValueSource(strings = {"2,5", "-1", "100.01", "2.555", "3%", "três"})
    @DisplayName("Número que não dá para cobrar não deixa a aplicação subir, e o erro diz qual variável corrigir")
    void numeroInvalido(String valor) {
        assertThatThrownBy(() -> new TaxaDoServico(valor, "")).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("FRETAI_TAXA_EMPRESA").hasMessageContaining(valor);
        assertThatThrownBy(() -> new TaxaDoServico("", valor)).hasMessageContaining("FRETAI_TAXA_PESSOA_FISICA");
    }

    private static UsuarioLogado quem(Papel papel) {
        return new UsuarioLogado(UUID.randomUUID(), papel, papel == Papel.EMPRESA ? UUID.randomUUID() : null);
    }
}

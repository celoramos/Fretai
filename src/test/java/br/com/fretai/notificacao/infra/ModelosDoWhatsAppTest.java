package br.com.fretai.notificacao.infra;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.fretai.notificacao.domain.TipoNotificacao;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;
import java.util.Properties;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;
import java.util.stream.IntStream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;

/** Aviso sem modelo não sai, e só o log fica sabendo: o tipo novo tem de vir com o nome e o texto do modelo dele. */
@DisplayName("Modelos de mensagem do WhatsApp")
class ModelosDoWhatsAppTest {

    /** No guia, cada modelo é "### nome", o texto num bloco de código e um exemplo por variável. */
    private static final Pattern NO_GUIA = Pattern.compile("(?m)^### (\\w+)\\R[^#]*?```text\\R(.+?)\\R```(?:\\R\\RExemplos: (.+))?$");
    private static final Pattern VARIAVEL = Pattern.compile("\\{\\{(\\d+)}}");

    private record Modelo(String nome, String texto, List<String> exemplos) {}

    @Test
    @DisplayName("todo tipo de aviso tem um modelo no application.yml")
    void todoTipoTemModelo() {
        Properties configuracao = configuracao();

        assertThat(Arrays.stream(TipoNotificacao.values())
                .filter(tipo -> configuracao.getProperty("fretai.whatsapp.templates." + tipo.name(), "").isBlank()))
                .isEmpty();
    }

    @Test
    @DisplayName("todo modelo do application.yml tem no guia o texto para colar, e só eles")
    void todoModeloTemTexto() throws IOException {
        Properties configuracao = configuracao();
        List<String> nomes = Arrays.stream(TipoNotificacao.values())
                .map(tipo -> configuracao.getProperty("fretai.whatsapp.templates." + tipo.name())).toList();

        assertThat(modelosDoGuia()).extracting(Modelo::nome).containsExactlyInAnyOrderElementsOf(nomes);
    }

    @Test
    @DisplayName("os textos seguem o que a Meta recusa: variável fora de ordem, na ponta, sem exemplo ou sem texto em volta")
    void textosQueAMetaAceita() throws IOException {
        List<Modelo> modelos = modelosDoGuia();

        assertThat(modelos).extracting(Modelo::texto).doesNotHaveDuplicates();
        for (Modelo m : modelos) {
            List<Integer> variaveis = VARIAVEL.matcher(m.texto()).results().map(v -> Integer.valueOf(v.group(1))).toList();
            assertThat(variaveis).as(m.nome()).isEqualTo(IntStream.rangeClosed(1, variaveis.size()).boxed().toList());
            assertThat(m.exemplos()).as(m.nome()).hasSameSizeAs(variaveis);
            assertThat(m.texto()).as(m.nome()).hasSizeLessThan(1024)
                    .doesNotStartWith("{{").doesNotMatch("(?sU).*}}\\W*").doesNotContainPattern("(?U)}}\\W*\\{\\{");
            assertThat(VARIAVEL.matcher(m.texto()).replaceAll("").split("(?U)\\W+")).as(m.nome())
                    .hasSizeGreaterThan(3 * variaveis.size());
        }
    }

    private static Properties configuracao() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        return yaml.getObject();
    }

    private static List<Modelo> modelosDoGuia() throws IOException {
        return NO_GUIA.matcher(Files.readString(Path.of("deploy/whatsapp.md"))).results()
                .map(ModelosDoWhatsAppTest::modelo).toList();
    }

    private static Modelo modelo(MatchResult m) {
        return new Modelo(m.group(1), m.group(2), m.group(3) == null ? List.of() : List.of(m.group(3).split(" \\| ")));
    }
}

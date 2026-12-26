package br.com.fretai.notificacao.infra;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.fretai.notificacao.domain.TipoNotificacao;
import java.util.Arrays;
import java.util.Properties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;

/** Aviso sem modelo não sai, e só o log fica sabendo: o tipo novo tem de vir com o nome do modelo dele. */
@DisplayName("Modelos de mensagem do WhatsApp")
class ModelosDoWhatsAppTest {

    @Test
    @DisplayName("todo tipo de aviso tem um modelo no application.yml")
    void todoTipoTemModelo() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties configuracao = yaml.getObject();

        assertThat(Arrays.stream(TipoNotificacao.values())
                .filter(tipo -> configuracao.getProperty("fretai.whatsapp.templates." + tipo.name(), "").isBlank()))
                .isEmpty();
    }
}

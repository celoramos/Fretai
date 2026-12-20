package br.com.fretai.shared.infra;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.config.ConfigurableListableBeanFactory;
import org.springframework.context.EnvironmentAware;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

/**
 * Fora dos profiles dev e test, a aplicação não sobe com configuração de desenvolvimento.
 *
 * <p>Antes, uma variável esquecida no deploy fazia o sistema cair calado no PSP falso (com o webhook
 * aceitando um token público), no verificador facial que aprova qualquer rosto, no link de senha nova
 * gravado no log e em chaves aleatórias a cada subida. Agora a subida para e diz o que falta.
 *
 * <p>É um {@link BeanFactoryPostProcessor} para rodar antes de qualquer bean: sem ele, a falta do PSP real
 * apareceria como um "No qualifying bean" sobre o gateway, que não diz o que configurar.
 */
@Component
@Profile("!dev & !test")
public class ValidadorConfiguracaoProducao implements BeanFactoryPostProcessor, EnvironmentAware {

    /** Senha que o docker-compose usa quando DB_PASSWORD não vem: serve na sua máquina, nunca no ar. */
    private static final String SENHA_PADRAO_DO_BANCO = "fretai";

    /** Segredos de assinatura (JWT, links de arquivo) e o token do webhook: 32 bytes ou mais. */
    private static final int SEGREDO_MINIMO = 32;

    private Environment ambiente;

    @Override
    public void setEnvironment(Environment ambiente) {
        this.ambiente = ambiente;
    }

    @Override
    public void postProcessBeanFactory(ConfigurableListableBeanFactory fabrica) {
        List<String> faltas = problemas(ambiente);
        if (!faltas.isEmpty()) {
            throw new IllegalStateException("A configuração de produção está incompleta (para desenvolver, use o profile dev):\n - "
                    + String.join("\n - ", faltas));
        }
    }

    static List<String> problemas(Environment env) {
        List<String> faltas = new ArrayList<>();
        if (!env.acceptsProfiles(Profiles.of("asaas"))) {
            faltas.add("pagamento: ative o PSP real com SPRING_PROFILES_ACTIVE=asaas");
        }
        if (!"uniface".equals(env.getProperty("fretai.rosto.provedor"))) {
            faltas.add("conferência facial: defina FRETAI_ROSTO_PROVEDOR=uniface");
        }
        if (!chaveAes(env.getProperty("fretai.rosto.chave"))) {
            faltas.add("biometria: defina FRETAI_ROSTO_CHAVE (base64 de 32 bytes)");
        }
        if (!chaveAes(env.getProperty("fretai.dados.chave"))) {
            faltas.add("dados pessoais: defina FRETAI_DADOS_CHAVE (base64 de 32 bytes) e guarde uma cópia em lugar seguro "
                    + "(sem ela, os CPFs e as chaves Pix do banco não abrem)");
        }
        if ("uniface".equals(env.getProperty("fretai.rosto.provedor")) && vazio(env, "fretai.rosto.token")) {
            faltas.add("conferência facial: defina FRETAI_ROSTO_TOKEN (sem ele, qualquer um na rede chama o serviço de rosto)");
        }
        if (env.acceptsProfiles(Profiles.of("asaas")) && curto(env, "fretai.pagamento.asaas.webhook-token")) {
            faltas.add("pagamento: defina ASAAS_WEBHOOK_TOKEN com " + SEGREDO_MINIMO
                    + " caracteres ou mais (é ele que prova que o aviso de pagamento veio do Asaas)");
        }
        if (!env.getProperty("fretai.email.habilitado", Boolean.class, false)) {
            faltas.add("senha nova: ligue o e-mail com FRETAI_EMAIL_HABILITADO=true (sem ele, o link vai para o log)");
        }
        if (curto(env, "fretai.jwt.segredo")) {
            faltas.add("login: defina FRETAI_JWT_SEGREDO (32 bytes ou mais)");
        }
        // O segredo assina os links de arquivo do disco local; com S3 os links vêm assinados pelo próprio S3.
        boolean arquivosLocais = "local".equals(env.getProperty("fretai.arquivos.provedor", "local"));
        if (arquivosLocais && curto(env, "fretai.arquivos.segredo")) {
            faltas.add("arquivos: defina FRETAI_ARQUIVOS_SEGREDO (32 bytes ou mais)");
        }
        if (arquivosLocais && !https(env.getProperty("fretai.arquivos.local.url-base"))) {
            faltas.add("arquivos: FRETAI_URL_PUBLICA precisa começar com https:// (os links de documento passam por ela)");
        }
        if (!https(env.getProperty("fretai.front.url"))) {
            faltas.add("endereço: FRETAI_URL_FRONT precisa começar com https:// (o link de senha nova vai por e-mail)");
        }
        String senhaBanco = env.getProperty("spring.datasource.password", "");
        if (senhaBanco.isBlank() || SENHA_PADRAO_DO_BANCO.equals(senhaBanco)) {
            faltas.add("banco: defina DB_PASSWORD com uma senha própria (vazia ou a padrão do docker-compose não vale)");
        }
        return faltas;
    }

    private static boolean curto(Environment env, String propriedade) {
        String valor = env.getProperty(propriedade);
        return valor == null || valor.getBytes(StandardCharsets.UTF_8).length < SEGREDO_MINIMO;
    }

    private static boolean https(String url) {
        return url != null && url.startsWith("https://");
    }

    /** Base64 válido de exatamente 32 bytes (AES-256). */
    private static boolean chaveAes(String base64) {
        if (base64 == null || base64.isBlank()) {
            return false;
        }
        try {
            return Base64.getDecoder().decode(base64.trim()).length == 32;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static boolean vazio(Environment env, String propriedade) {
        String valor = env.getProperty(propriedade);
        return valor == null || valor.isBlank();
    }
}

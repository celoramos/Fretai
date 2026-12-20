package br.com.fretai.shared.infra;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.password.CompromisedPasswordChecker;
import org.springframework.security.authentication.password.CompromisedPasswordDecision;
import org.springframework.security.web.authentication.password.HaveIBeenPwnedRestApiPasswordChecker;

/**
 * Consulta ao Have I Been Pwned. A senha não sai daqui: vão só os 5 primeiros caracteres do SHA-1 dela, e a
 * comparação é feita aqui com os finais que voltam. Serviço fora do ar ou lento não impede o cadastro: a senha
 * passa só pela lista local ({@link br.com.fretai.shared.validacao.SenhaSeguraValidator}).
 */
@Configuration
class SenhasVazadasConfig {

    @Bean
    CompromisedPasswordChecker senhasVazadas(
            @Value("${fretai.senha.conferir-vazamento:true}") boolean conferir,
            @Value("${fretai.senha.url-vazamento:https://api.pwnedpasswords.com/range/}") String url,
            @Value("${fretai.senha.timeout:2s}") Duration timeout) {
        if (!conferir) {
            return senha -> new CompromisedPasswordDecision(false);
        }
        HaveIBeenPwnedRestApiPasswordChecker checker = new HaveIBeenPwnedRestApiPasswordChecker();
        checker.setRestClient(RestClients.comTimeout(url, timeout).build());
        return checker;
    }
}

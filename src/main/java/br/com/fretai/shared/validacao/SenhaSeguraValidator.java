package br.com.fretai.shared.validacao;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.Locale;
import java.util.Set;
import org.springframework.security.authentication.password.CompromisedPasswordChecker;

/**
 * Primeiro a lista daqui, sem rede; depois a base pública de senhas vazadas. Roda na validação do corpo, antes
 * do service: a consulta externa não segura transação nem conexão com o banco.
 */
public class SenhaSeguraValidator implements ConstraintValidator<SenhaSegura, String> {

    private static final int MINIMO = 8;
    private static final int MAXIMO = 72;

    /** As campeãs de vazamento com 8 letras ou mais, e as óbvias por aqui. Em minúsculas. */
    private static final Set<String> COMUNS = Set.of(
            "12345678", "123456789", "1234567890", "0123456789", "87654321", "987654321", "12341234", "123123123",
            "password", "password1", "password123", "passw0rd", "qwertyui", "qwertyuiop", "qwerty123", "qwerty12",
            "1q2w3e4r", "1q2w3e4r5t", "1qaz2wsx", "abcd1234", "abc12345", "abcdefgh", "asdfghjk", "iloveyou",
            "admin123", "administrador", "welcome1", "sunshine", "princess", "football", "senha123", "senha1234",
            "senha12345", "senha123456", "minhasenha", "mudar123", "brasil123", "brasil2026", "flamengo",
            "corinthians", "palmeiras", "saopaulo", "internacional", "caminhao", "caminhoneiro", "motorista",
            "fretai123", "fretai2026", "teste123", "familia123", "deus1234", "jesus123");

    private final CompromisedPasswordChecker vazadas;

    public SenhaSeguraValidator(CompromisedPasswordChecker vazadas) {
        this.vazadas = vazadas;
    }

    @Override
    public boolean isValid(String senha, ConstraintValidatorContext contexto) {
        // Nula (conta com Google), curta ou comprida demais: quem responde são as outras validações do campo.
        if (senha == null || senha.length() < MINIMO || senha.length() > MAXIMO) {
            return true;
        }
        boolean umCaractereSo = senha.chars().distinct().count() == 1;
        return !umCaractereSo && !COMUNS.contains(senha.toLowerCase(Locale.ROOT))
                && !vazadas.check(senha).isCompromised();
    }
}

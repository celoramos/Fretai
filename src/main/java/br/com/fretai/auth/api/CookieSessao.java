package br.com.fretai.auth.api;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/**
 * O refresh token viaja só neste cookie. httpOnly: nenhum script da página o lê. SameSite=Strict: página de outro
 * site não consegue usá-lo. O caminho restringe o envio às rotas de login.
 *
 * <p>Secure acompanha o endereço do app: https em produção (a subida exige), http na máquina do desenvolvedor.
 */
@Component
class CookieSessao {

    static final String NOME = "fretai_sessao";
    private static final String CAMINHO = "/api/auth";

    private final Duration validade;
    private final boolean seguro;

    CookieSessao(@Value("${fretai.jwt.validade-refresh:30d}") Duration validade,
                 @Value("${fretai.front.url}") String urlFront) {
        this.validade = validade;
        this.seguro = urlFront.startsWith("https://");
    }

    String com(String refreshToken) {
        return cookie(refreshToken, validade);
    }

    /** Validade zero: o navegador apaga o que tiver. */
    String apagado() {
        return cookie("", Duration.ZERO);
    }

    private String cookie(String valor, Duration duracao) {
        return ResponseCookie.from(NOME, valor).httpOnly(true).secure(seguro).sameSite("Strict").path(CAMINHO)
                .maxAge(duracao).build().toString();
    }
}

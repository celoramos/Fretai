package br.com.fretai.auth.domain;

import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.time.Duration;

/** Porta para assinar access tokens. A implementação (JWT HMAC) fica na infra. */
public interface EmissorToken {

    /** @param versaoSessao a do usuário agora; se ela subir depois, este token deixa de valer */
    String emitir(UsuarioLogado usuario, int versaoSessao);

    Duration validade();
}

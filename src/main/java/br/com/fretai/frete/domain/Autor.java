package br.com.fretai.frete.domain;

import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.util.UUID;

/** Quem provocou uma mudança no frete, para a trilha de auditoria. */
public record Autor(UUID id, Papel papel) {

    /** Mudanças automáticas: job de liberação de saldo, webhook do PSP. */
    public static final Autor SISTEMA = new Autor(null, null);

    /** Foi quem contratou o frete, e não o motorista, o administrador ou o sistema. */
    public boolean contratou() {
        return papel == Papel.CLIENTE || papel == Papel.EMPRESA;
    }

    public static Autor de(UsuarioLogado usuario) {
        return new Autor(usuario.id(), usuario.papel());
    }
}

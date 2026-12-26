package br.com.fretai.auth.application.dto;

import br.com.fretai.shared.seguranca.Papel;
import java.util.UUID;

/**
 * Quem está logado: o que o token diz (id, papel, empresa) e o que o menu da conta mostra (nome, e-mail).
 *
 * @param temSenha        falso na conta que só entra pelo Google, que confirma com ele o que a outra confirma com a senha
 * @param emailConfirmado falso enquanto a pessoa não abre o link do cadastro
 */
public record EuResponse(UUID id, Papel papel, UUID empresaId, String nome, String email, boolean temSenha,
                         boolean emailConfirmado) {
}

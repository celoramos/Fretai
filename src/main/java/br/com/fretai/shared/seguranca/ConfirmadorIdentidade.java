package br.com.fretai.shared.seguranca;

import java.util.UUID;

/**
 * Prova de que quem está com a sessão é o dono da conta, pedida antes de ações que mexem no dinheiro (trocar
 * a chave Pix). A sessão sozinha não basta: um token roubado não pode mudar para onde vai o pagamento.
 * Fica em shared para o módulo de usuário pedir a prova sem depender do módulo de autenticação.
 */
public interface ConfirmadorIdentidade {

    /**
     * Conta com senha confirma com a senha; conta só com Google, com uma credencial nova da mesma conta Google.
     *
     * @throws br.com.fretai.shared.exception.RegraNegocioException a prova não confere
     * @throws br.com.fretai.shared.exception.MuitasTentativasException tentativas demais em pouco tempo
     */
    void confirmar(UUID usuarioId, String senhaAtual, String credencialGoogle);
}

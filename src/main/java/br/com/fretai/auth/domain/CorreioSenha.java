package br.com.fretai.auth.domain;

/**
 * Entrega os links da conta, o de senha nova e o que confirma o e-mail: por e-mail (SMTP) ou, em desenvolvimento, no log.
 * Uma falha na entrega não pode virar erro para quem chamou: a resposta do pedido de link é a mesma
 * exista a conta ou não.
 */
public interface CorreioSenha {

    /** @param link endereço da tela de senha nova, com o token de uso único */
    void enviarLink(String email, String nome, String link);

    /** @param link endereço da tela que confirma o e-mail do cadastro, com o token */
    void enviarConfirmacao(String email, String nome, String link);
}

package br.com.fretai.usuario.domain;

import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.util.Optional;

/**
 * O que ainda prende a pessoa ao Fretaí e impede de fechar a conta. Cada módulo responde pelo que guarda (fretes,
 * dinheiro), porque o de usuário não conhece nenhum dos dois.
 */
public interface PendenciasDaConta {

    /** A primeira pendência, na frase que a pessoa vai ler, com o que fazer; vazio quando não há nenhuma. */
    Optional<String> primeira(UsuarioLogado dono);
}

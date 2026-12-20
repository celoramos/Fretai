package br.com.fretai.usuario.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UsuarioRepository extends JpaRepository<Usuario, UUID> {

    boolean existsByCpf(String cpf);

    boolean existsByEmailIgnoreCase(String email);

    Optional<Usuario> findByEmailIgnoreCase(String email);

    Optional<Usuario> findByGoogleSub(String googleSub);

    /** Só a versão, sem carregar a entidade: roda em toda requisição com token. Vazio = conta desativada ou apagada. */
    @Query("SELECT u.versaoSessao FROM Usuario u WHERE u.id = :id AND u.ativo = true")
    Optional<Integer> versaoDaSessao(UUID id);
}

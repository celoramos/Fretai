package br.com.fretai.auth.domain;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {

    Optional<RefreshToken> findByHash(String hash);

    /** Senha nova, ou um token trocado há tempo que voltou: todas as sessões caem, sem tolerância. */
    @Modifying
    @Query("UPDATE RefreshToken r SET r.revogado = true, r.trocadoEm = null WHERE r.usuarioId = :usuarioId")
    int revogarTodos(UUID usuarioId);

    /** Vencido não renova a sessão nem denuncia reuso: já pode sair do banco. */
    @Modifying
    @Query("DELETE FROM RefreshToken r WHERE r.expiraEm < :agora")
    int apagarVencidos(Instant agora);
}

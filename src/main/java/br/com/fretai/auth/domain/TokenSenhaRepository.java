package br.com.fretai.auth.domain;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TokenSenhaRepository extends JpaRepository<TokenSenha, UUID> {

    Optional<TokenSenha> findByHashAndFinalidade(String hash, FinalidadeToken finalidade);

    /** Pedido novo: os links abertos de antes, para a mesma coisa, deixam de valer. */
    @Modifying
    @Query("""
            UPDATE TokenSenha t SET t.usadoEm = :agora
            WHERE t.usuarioId = :usuarioId AND t.finalidade = :finalidade AND t.usadoEm IS NULL""")
    int invalidarAbertos(UUID usuarioId, FinalidadeToken finalidade, Instant agora);

    /** Link vencido não troca a senha de ninguém, usado ou não: já pode sair do banco. */
    @Modifying
    @Query("DELETE FROM TokenSenha t WHERE t.expiraEm < :agora")
    int apagarVencidos(Instant agora);
}

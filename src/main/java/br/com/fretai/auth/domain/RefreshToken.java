package br.com.fretai.auth.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Sessão de longa duração. O valor que o navegador guarda nunca é gravado: só o hash
 * dele. Cada renovação troca este registro por outro (rotação).
 */
@Entity
public class RefreshToken {

    /**
     * Por quanto tempo o token recém-trocado ainda é aceito. Cobre a resposta que se perdeu no caminho (sinal
     * ruim, página recarregada no meio da troca): sem isso, a pessoa honesta seria tratada como cópia.
     */
    private static final Duration TOLERANCIA = Duration.ofSeconds(60);

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private UUID usuarioId;

    @Column(nullable = false, unique = true, length = 64)
    private String hash;

    @Column(nullable = false)
    private Instant expiraEm;

    @Column(nullable = false)
    private boolean revogado;

    /** Quando deu lugar ao token seguinte. Nulo no que ainda vale e no que caiu por saída ou senha nova. */
    private Instant trocadoEm;

    @Column(nullable = false)
    private Instant criadoEm;

    protected RefreshToken() {
    }

    public RefreshToken(UUID usuarioId, String hash, Instant expiraEm) {
        this.usuarioId = usuarioId;
        this.hash = hash;
        this.expiraEm = expiraEm;
        this.criadoEm = Instant.now();
    }

    public boolean valido(Instant agora) {
        return (!revogado || trocadoHaPouco(agora)) && agora.isBefore(expiraEm);
    }

    /** Já tinha dado lugar a outro, e não foi agora: quem apresenta este token guardou uma cópia. */
    public boolean reusado(Instant agora) {
        return trocadoEm != null && !trocadoHaPouco(agora);
    }

    private boolean trocadoHaPouco(Instant agora) {
        return trocadoEm != null && agora.isBefore(trocadoEm.plus(TOLERANCIA));
    }

    /** Dá lugar ao token seguinte. A tolerância conta da primeira troca: repetir não a estende. */
    public void trocar(Instant agora) {
        if (trocadoEm == null) {
            this.trocadoEm = agora;
        }
        this.revogado = true;
    }

    /** Cai de vez, sem tolerância. */
    public void revogar() {
        this.revogado = true;
        this.trocadoEm = null;
    }

    public UUID getUsuarioId() {return usuarioId;}

}

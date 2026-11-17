package br.com.fretai.identidade.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Uma selfie da saída, aprovada ou não. Falha técnica (serviço de rosto fora do ar) conta como não aprovada:
 * é o que deixa o contratante liberar a saída na mão, em vez de prender o caminhão no pátio.
 */
@Entity
public class ConferenciaSaida {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private UUID freteId;

    @Column(nullable = false)
    private UUID motoristaId;

    @Column(nullable = false)
    private boolean aprovada;

    @Column(nullable = false)
    private boolean falhaTecnica;

    private Double similaridade;
    private Double confiancaVida;

    @Column(nullable = false)
    private Instant criadoEm;

    protected ConferenciaSaida() {
    }

    private ConferenciaSaida(UUID freteId, UUID motoristaId, boolean aprovada, boolean falhaTecnica,
                             Double similaridade, Double confiancaVida) {
        this.freteId = Objects.requireNonNull(freteId);
        this.motoristaId = Objects.requireNonNull(motoristaId);
        this.aprovada = aprovada;
        this.falhaTecnica = falhaTecnica;
        this.similaridade = similaridade;
        this.confiancaVida = confiancaVida;
        this.criadoEm = Instant.now();
    }

    public static ConferenciaSaida medida(UUID freteId, UUID motoristaId, boolean aprovada, Double similaridade,
                                          double confiancaVida) {
        return new ConferenciaSaida(freteId, motoristaId, aprovada, false, similaridade, confiancaVida);
    }

    public static ConferenciaSaida falhaTecnica(UUID freteId, UUID motoristaId) {
        return new ConferenciaSaida(freteId, motoristaId, false, true, null, null);
    }

    public UUID getId() {return id;}
    public UUID getFreteId() {return freteId;}
    public UUID getMotoristaId() {return motoristaId;}
    public boolean isAprovada() {return aprovada;}
    public boolean isFalhaTecnica() {return falhaTecnica;}
    public Double getSimilaridade() {return similaridade;}
    public Double getConfiancaVida() {return confiancaVida;}
    public Instant getCriadoEm() {return criadoEm;}
}

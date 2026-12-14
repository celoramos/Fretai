package br.com.fretai.identidade.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Um cadastro facial do motorista. Vale o mais recente. A selfie só existe enquanto {@link StatusIdentidade#EM_REVISAO};
 * quem decide devolve a chave dela para quem chama apagar do armazenamento.
 */
@Entity
public class VerificacaoIdentidade {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private UUID motoristaId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatusIdentidade status;

    private Double similaridade;

    @Column(nullable = false)
    private double confiancaVida;

    @Column(nullable = false, length = 20)
    private String provedor;

    @Column(nullable = false, length = 300)
    private String chaveCnh;

    @Column(length = 300)
    private String chaveSelfie;

    /** O rosto da selfie, cifrado: é a referência da conferência na saída. */
    @Column(length = 4096)
    private String embeddingCifrado;

    private UUID decididoPor;
    private Instant decididoEm;

    @Column(length = 300)
    private String motivoRecusa;

    @Column(nullable = false)
    private Instant criadoEm;

    protected VerificacaoIdentidade() {
    }

    private VerificacaoIdentidade(UUID motoristaId, StatusIdentidade status, Double similaridade, double confiancaVida,
                                  String provedor, String chaveCnh, String chaveSelfie, String embeddingCifrado) {
        this.motoristaId = Objects.requireNonNull(motoristaId);
        this.status = status;
        this.similaridade = similaridade;
        this.confiancaVida = confiancaVida;
        this.provedor = Objects.requireNonNull(provedor);
        this.chaveCnh = Objects.requireNonNull(chaveCnh);
        this.chaveSelfie = chaveSelfie;
        this.embeddingCifrado = Objects.requireNonNull(embeddingCifrado);
        this.criadoEm = Instant.now();
    }

    /** O rosto bateu: aprovada na hora, sem guardar a selfie. */
    public static VerificacaoIdentidade aprovada(UUID motoristaId, Double similaridade, double confiancaVida,
                                                 String provedor, String chaveCnh, String embeddingCifrado) {
        return new VerificacaoIdentidade(motoristaId, StatusIdentidade.APROVADA, similaridade, confiancaVida, provedor,
                chaveCnh, null, embeddingCifrado);
    }

    /** Não bateu: fica para um administrador, que precisa ver a selfie ao lado da CNH. */
    public static VerificacaoIdentidade emRevisao(UUID motoristaId, Double similaridade, double confiancaVida,
                                                  String provedor, String chaveCnh, String chaveSelfie,
                                                  String embeddingCifrado) {
        return new VerificacaoIdentidade(motoristaId, StatusIdentidade.EM_REVISAO, similaridade, confiancaVida, provedor,
                chaveCnh, Objects.requireNonNull(chaveSelfie), embeddingCifrado);
    }

    /** @return a chave da selfie, para apagar do armazenamento */
    public String aprovar(UUID administrador) {
        exigirRevisao();
        this.status = StatusIdentidade.APROVADA;
        return decidir(administrador);
    }

    /** O rosto também sai: recusado não vira referência de nada. @return a chave da selfie, para apagar */
    public String recusar(UUID administrador, String motivo) {
        exigirRevisao();
        this.status = StatusIdentidade.RECUSADA;
        this.motivoRecusa = motivo;
        this.embeddingCifrado = null;
        return decidir(administrador);
    }

    /** Conta desativada: selfie e rosto saem; ficam o resultado e a CNH, como os outros documentos. */
    public List<String> apagarBiometria() {
        List<String> apagar = new ArrayList<>();
        if (chaveSelfie != null) {
            apagar.add(chaveSelfie);
        }
        this.chaveSelfie = null;
        this.embeddingCifrado = null;
        return apagar;
    }

    private String decidir(UUID administrador) {
        this.decididoPor = administrador;
        this.decididoEm = Instant.now();
        String selfie = chaveSelfie;
        this.chaveSelfie = null;
        return selfie;
    }

    private void exigirRevisao() {
        if (status != StatusIdentidade.EM_REVISAO) {
            throw new IllegalStateException("Este cadastro facial já foi decidido.");
        }
    }

    public UUID getId() {return id;}
    public UUID getMotoristaId() {return motoristaId;}
    public StatusIdentidade getStatus() {return status;}
    public Double getSimilaridade() {return similaridade;}
    public double getConfiancaVida() {return confiancaVida;}
    public String getProvedor() {return provedor;}
    public String getChaveCnh() {return chaveCnh;}
    public String getChaveSelfie() {return chaveSelfie;}
    public String getEmbeddingCifrado() {return embeddingCifrado;}
    public UUID getDecididoPor() {return decididoPor;}
    public Instant getDecididoEm() {return decididoEm;}
    public String getMotivoRecusa() {return motivoRecusa;}
    public Instant getCriadoEm() {return criadoEm;}
}

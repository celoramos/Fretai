package br.com.fretai.frete.domain;

import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.Papel;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

/**
 * Um problema na estrada que precisa de gente: quebra, acidente, roubo ou divergência na entrega. Enquanto
 * está aberta, o saldo do motorista fica guardado; o suporte fala com os dois lados e registra a solução.
 */
@Entity
public class Ocorrencia {

    /** Com o frete fechado e antes de o saldo sair: é aí que há carga na estrada e dinheiro a proteger. */
    private static final Set<StatusFrete> ABERTAS_EM = Set.of(StatusFrete.ACEITO, StatusFrete.EM_TRANSITO,
            StatusFrete.ENTREGUE);

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "frete_id")
    private Frete frete;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TipoOcorrencia tipo;

    @Column(nullable = false, length = 1000)
    private String descricao;

    @Column(nullable = false)
    private UUID abertaPor;

    @Enumerated(EnumType.STRING)
    @Column(name = "papel_de_quem_abriu", nullable = false, length = 20)
    private Papel papelDeQuemAbriu;

    private Double latitude;
    private Double longitude;

    @Column(nullable = false)
    private Instant abertaEm;

    private Instant resolvidaEm;
    private UUID resolvidaPor;

    @Column(length = 1000)
    private String resolucao;

    protected Ocorrencia() {
    }

    public Ocorrencia(Frete frete, TipoOcorrencia tipo, String descricao, Double latitude, Double longitude,
                      Autor autor, Instant agora) {
        if (!ABERTAS_EM.contains(frete.getStatus())) {
            throw new RegraNegocioException("Ocorrência vale com o frete fechado, do aceite até o saldo sair.");
        }
        this.id = UUID.randomUUID();
        this.frete = frete;
        this.tipo = tipo;
        this.descricao = descricao.strip();
        this.latitude = latitude;
        this.longitude = longitude;
        this.abertaPor = autor.id();
        this.papelDeQuemAbriu = autor.papel();
        this.abertaEm = agora;
        frete.anotar(autor, "Ocorrência aberta: " + tipo.rotulo() + ".");
    }

    public void resolver(String resolucao, Autor administrador, Instant agora) {
        if (!estaAberta()) {
            throw new RegraNegocioException("Esta ocorrência já foi resolvida.");
        }
        this.resolucao = resolucao.strip();
        this.resolvidaPor = administrador.id();
        this.resolvidaEm = agora;
        frete.anotar(administrador, "Ocorrência resolvida pelo suporte: " + this.resolucao);
    }

    public boolean estaAberta() {
        return resolvidaEm == null;
    }

    public UUID getId() {return id;}
    public Frete getFrete() {return frete;}
    public TipoOcorrencia getTipo() {return tipo;}
    public String getDescricao() {return descricao;}
    public UUID getAbertaPor() {return abertaPor;}
    public Papel getPapelDeQuemAbriu() {return papelDeQuemAbriu;}
    public Double getLatitude() {return latitude;}
    public Double getLongitude() {return longitude;}
    public Instant getAbertaEm() {return abertaEm;}
    public Instant getResolvidaEm() {return resolvidaEm;}
    public String getResolucao() {return resolucao;}
}

package br.com.fretai.documento.domain;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.domain.Motorista;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Documento de um motorista: enviado para um frete específico ou guardado no cofre dele (sem frete),
 * valendo para todos. A regra de quem pode ver mora aqui ({@link #podeSerVistoPor}), para não depender
 * de cada endpoint lembrar dela.
 * <p>
 * CNH, CRLV, RNTRC e apólices vencem: o administrador lê a validade ao verificar, e documento vencido
 * impede o motorista de negociar até ele enviar outro.
 */
@Entity
public class Documento {

    /** Depois do aceite a empresa já escolheu este motorista: só aí os documentos dele aparecem para ela. */
    private static final Set<StatusFrete> CONTRATANTE_VE = Set.of(StatusFrete.ACEITO, StatusFrete.EM_TRANSITO,
            StatusFrete.ENTREGUE, StatusFrete.PAGO);

    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "motorista_id")
    private Motorista motorista;

    /** Null = documento do cofre do motorista. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "frete_id")
    private Frete frete;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoDocumento tipo;

    @Column(nullable = false, unique = true, length = 300)
    private String chave;

    @Column(nullable = false, length = 50)
    private String contentType;

    @Column(nullable = false)
    private long tamanhoBytes;

    @Column(nullable = false)
    private boolean verificado;

    private UUID verificadoPor;
    private Instant verificadoEm;

    private UUID recusadoPor;
    private Instant recusadoEm;

    @Column(length = 300)
    private String motivoRecusa;

    private LocalDate validoAte;

    private Instant avisoVencimentoEm;

    @Column(nullable = false)
    private Instant criadoEm;

    protected Documento() {
    }

    /** @param frete null para o cofre do motorista */
    public Documento(Motorista motorista, Frete frete, TipoDocumento tipo, String chave, String contentType,
                     long tamanhoBytes) {
        this.motorista = Objects.requireNonNull(motorista);
        this.frete = frete;
        this.tipo = Objects.requireNonNull(tipo);
        this.chave = Objects.requireNonNull(chave);
        this.contentType = Objects.requireNonNull(contentType);
        this.tamanhoBytes = tamanhoBytes;
        this.criadoEm = Instant.now();
    }

    /**
     * O dono sempre vê; o administrador sempre vê; a empresa que contratou só
     * depois que este motorista foi aceito naquele frete. Qualquer outro: não.
     * Recusado não vai para a empresa: pode ser ilegível, ou de outra pessoa.
     */
    public boolean podeSerVistoPor(UsuarioLogado quem) {
        if (quem.isAdmin() || motorista.getId().equals(quem.id())) {
            return true;
        }
        return recusadoEm == null && frete != null
                && frete.ehContratante(quem)
                && frete.getMotorista() != null
                && frete.getMotorista().getId().equals(motorista.getId())
                && CONTRATANTE_VE.contains(frete.getStatus());
    }

    /**
     * @param validoAte a validade impressa no documento; obrigatória para os tipos que vencem
     * @throws RegraNegocioException se já foi recusado, se falta a validade ou se ele já venceu
     */
    public void verificar(UUID administradorId, LocalDate validoAte, LocalDate hoje) {
        if (recusadoEm != null) {
            throw new RegraNegocioException("Este documento foi recusado. O motorista precisa enviar outro.");
        }
        if (tipo.isTemValidade() && validoAte == null) {
            throw new RegraNegocioException("Informe a validade impressa no documento (" + tipo.getDescricao() + ").");
        }
        if (validoAte != null && validoAte.isBefore(hoje)) {
            throw new RegraNegocioException("Documento vencido em " + validoAte.format(DATA)
                    + ". Recuse-o para o motorista enviar um em dia.");
        }
        this.validoAte = validoAte;
        this.verificado = true;
        this.verificadoPor = administradorId;
        this.verificadoEm = Instant.now();
    }

    /**
     * Recusado não volta para a fila: o motorista envia outro arquivo, que entra como documento novo.
     *
     * @throws RegraNegocioException se já foi verificado ou recusado
     */
    public void recusar(UUID administradorId, String motivo) {
        if (verificado) {
            throw new RegraNegocioException("Este documento já foi verificado.");
        }
        if (recusadoEm != null) {
            throw new RegraNegocioException("Este documento já foi recusado.");
        }
        this.recusadoPor = administradorId;
        this.recusadoEm = Instant.now();
        this.motivoRecusa = Objects.requireNonNull(motivo);
    }

    /** Verificado e com a validade já passada. */
    public boolean vencidoEm(LocalDate hoje) {
        return verificado && validoAte != null && validoAte.isBefore(hoje);
    }

    public boolean isDoCofre() {
        return frete == null;
    }

    public void registrarAvisoDeVencimento() {
        this.avisoVencimentoEm = Instant.now();
    }

    public UUID getId() {return id;}
    public Motorista getMotorista() {return motorista;}
    public Frete getFrete() {return frete;}
    public TipoDocumento getTipo() {return tipo;}
    public String getChave() {return chave;}
    public String getContentType() {return contentType;}
    public long getTamanhoBytes() {return tamanhoBytes;}
    public boolean isVerificado() {return verificado;}
    public Instant getVerificadoEm() {return verificadoEm;}
    public Instant getRecusadoEm() {return recusadoEm;}
    public String getMotivoRecusa() {return motivoRecusa;}
    public Instant getCriadoEm() {return criadoEm;}
    public LocalDate getValidoAte() {return validoAte;}
    public Instant getAvisoVencimentoEm() {return avisoVencimentoEm;}
}

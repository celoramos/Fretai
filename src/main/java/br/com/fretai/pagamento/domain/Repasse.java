package br.com.fretai.pagamento.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

/**
 * Um Pix para o motorista, gravado antes de sair. O id é a referência que o PSP recebe: é por ele que se descobre,
 * depois de uma resposta perdida, se o dinheiro foi.
 */
@Entity
public class Repasse {

    /** Pix que falha três vezes não é azar: a chave não existe mais, a conta foi encerrada. */
    public static final int TENTATIVAS_POR_RODADA = 3;

    private static final int MAXIMO_DO_MOTIVO = 500;

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pagamento_id")
    private Pagamento pagamento;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Parcela parcela;

    /** 1 no primeiro Pix da parcela; cada falha abre a seguinte. */
    @Column(nullable = false)
    private int tentativa;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal valor;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatusRepasse status;

    @Column(unique = true, length = 100)
    private String transferenciaId;

    @Column(length = MAXIMO_DO_MOTIVO)
    private String motivoFalha;

    @Column(nullable = false)
    private Instant criadoEm;

    /** Quando alguém assumiu este envio pela última vez. Também diz se quem assumiu ainda é o dono dele. */
    @Column(nullable = false)
    private Instant tentadoEm;

    protected Repasse() {
    }

    public Repasse(Pagamento pagamento, Parcela parcela, int tentativa, Instant agora) {
        this.id = UUID.randomUUID();
        this.pagamento = Objects.requireNonNull(pagamento);
        this.parcela = Objects.requireNonNull(parcela);
        this.tentativa = tentativa;
        this.valor = pagamento.valorDa(parcela);
        this.status = StatusRepasse.EM_ENVIO;
        this.criadoEm = noBanco(agora);
        this.tentadoEm = criadoEm;
    }

    /** Parado desde antes de {@code limite}: quem estava enviando já desistiu ou caiu. */
    public boolean abandonadoDesde(Instant limite) {
        return status == StatusRepasse.EM_ENVIO && !tentadoEm.isAfter(limite);
    }

    public void assumir(Instant agora) {
        this.tentadoEm = noBanco(agora);
    }

    /** Ninguém mais assumiu nem concluiu este envio desde {@code quando}? */
    public boolean assumidoEm(Instant quando) {
        return status == StatusRepasse.EM_ENVIO && tentadoEm.equals(quando);
    }

    /** @param transferenciaId nulo só na devolução: o PSP não dá um id a ela */
    public void registrarEnvio(String transferenciaId) {
        if (status != StatusRepasse.EM_ENVIO) {
            throw new IllegalStateException("Repasse já enviado. (status atual: " + status + ")");
        }
        if (transferenciaId == null && parcela != Parcela.DEVOLUCAO) {
            throw new IllegalStateException("O PSP não devolveu o id da transferência.");
        }
        this.transferenciaId = transferenciaId;
        this.status = StatusRepasse.ENVIADO;
    }

    /** O PSP avisou que o Pix chegou. */
    public void concluir() {
        if (status != StatusRepasse.ENVIADO && status != StatusRepasse.CONCLUIDO) {
            throw new IllegalStateException("Só repasse enviado é concluído. (status atual: " + status + ")");
        }
        this.status = StatusRepasse.CONCLUIDO;
    }

    /**
     * @param transferenciaId nulo se o PSP recusou o pedido na hora
     * @param motivo          o que o PSP disse; pode vir nulo, e pode ter dado pessoal: não vai para a trilha do frete
     */
    public void registrarFalha(String transferenciaId, String motivo) {
        if (status != StatusRepasse.EM_ENVIO && status != StatusRepasse.ENVIADO) {
            throw new IllegalStateException("Este repasse já terminou. (status atual: " + status + ")");
        }
        this.transferenciaId = transferenciaId;
        this.motivoFalha = motivo == null || motivo.length() <= MAXIMO_DO_MOTIVO ? motivo
                : motivo.substring(0, MAXIMO_DO_MOTIVO);
        this.status = StatusRepasse.FALHOU;
    }

    /** Falhou pela última vez da rodada: o próximo só vai se um administrador mandar. */
    public boolean esgotouARodada() {
        return status == StatusRepasse.FALHOU && tentativa % TENTATIVAS_POR_RODADA == 0;
    }

    /** O banco guarda microssegundos: sem cortar aqui, a data lida de volta seria diferente da gravada. */
    private static Instant noBanco(Instant instante) {
        return instante.truncatedTo(ChronoUnit.MICROS);
    }

    public UUID getId() {return id;}
    public Pagamento getPagamento() {return pagamento;}
    public Parcela getParcela() {return parcela;}
    public int getTentativa() {return tentativa;}
    public BigDecimal getValor() {return valor;}
    public StatusRepasse getStatus() {return status;}
    public String getTransferenciaId() {return transferenciaId;}
    public String getMotivoFalha() {return motivoFalha;}
    public Instant getCriadoEm() {return criadoEm;}
    public Instant getTentadoEm() {return tentadoEm;}
}

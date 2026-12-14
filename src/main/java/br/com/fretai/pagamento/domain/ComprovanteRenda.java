package br.com.fretai.pagamento.domain;

import br.com.fretai.usuario.domain.Motorista;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.UUID;

/**
 * Um comprovante de renda emitido. Guarda só o que o banco confere pelo código (período, total e
 * quantidade de fretes): as linhas saem dos pagamentos liberados, que não mudam depois de pagos.
 */
@Entity
public class ComprovanteRenda {

    /** Sem 0/O, 1/I/L: o código é digitado por alguém do banco olhando o papel. */
    private static final String ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    private static final int TAMANHO_CODIGO = 12;
    private static final SecureRandom SORTEIO = new SecureRandom();

    @Id
    private UUID id;

    @Column(nullable = false, unique = true, length = TAMANHO_CODIGO)
    private String codigo;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "motorista_id")
    private Motorista motorista;

    @Column(nullable = false)
    private LocalDate periodoInicio;

    @Column(nullable = false)
    private LocalDate periodoFim;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal total;

    @Column(nullable = false)
    private int fretes;

    @Column(nullable = false)
    private Instant emitidoEm;

    protected ComprovanteRenda() {
    }

    public ComprovanteRenda(Motorista motorista, LocalDate periodoInicio, LocalDate periodoFim, BigDecimal total,
                            int fretes, Instant emitidoEm) {
        this.id = UUID.randomUUID();
        this.codigo = sortearCodigo();
        this.motorista = motorista;
        this.periodoInicio = periodoInicio;
        this.periodoFim = periodoFim;
        this.total = total;
        this.fretes = fretes;
        this.emitidoEm = emitidoEm;
    }

    /** 31^12 combinações: ninguém acha um comprovante alheio chutando. */
    private static String sortearCodigo() {
        StringBuilder codigo = new StringBuilder(TAMANHO_CODIGO);
        for (int i = 0; i < TAMANHO_CODIGO; i++) {
            codigo.append(ALFABETO.charAt(SORTEIO.nextInt(ALFABETO.length())));
        }
        return codigo.toString();
    }

    /** Aceita o código como foi impresso (XXXX-XXXX-XXXX), com espaço ou em minúscula. */
    public static String normalizarCodigo(String digitado) {
        return digitado == null ? "" : digitado.replaceAll("[^0-9A-Za-z]", "").toUpperCase(Locale.ROOT);
    }

    /** Como vai no papel: em blocos de quatro. */
    public String getCodigoImpresso() {
        return codigo.substring(0, 4) + "-" + codigo.substring(4, 8) + "-" + codigo.substring(8);
    }

    public UUID getId() {return id;}
    public String getCodigo() {return codigo;}
    public Motorista getMotorista() {return motorista;}
    public LocalDate getPeriodoInicio() {return periodoInicio;}
    public LocalDate getPeriodoFim() {return periodoFim;}
    public BigDecimal getTotal() {return total;}
    public int getFretes() {return fretes;}
    public Instant getEmitidoEm() {return emitidoEm;}
}

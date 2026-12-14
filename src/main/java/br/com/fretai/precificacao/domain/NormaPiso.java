package br.com.fretai.precificacao.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.MonthDay;
import java.util.Objects;

/**
 * Qual norma da ANTT está carregada na tabela de coeficientes, desde quando vale e com que preço
 * de diesel foi calculada. Uma linha só.
 * <p>
 * A Lei 13.703/2018 (art. 5º) manda a ANTT publicar a tabela até 20 de janeiro e 20 de julho e
 * republicá-la sempre que o diesel variar 5% ou mais. {@link #situacao} diz se, por um desses dois
 * motivos, a tabela carregada pode ter ficado para trás.
 */
@Entity
@Table(name = "norma_piso_antt")
public class NormaPiso {

    public static final int ID = 1;

    /** Datas-limite das revisões semestrais. */
    static final MonthDay REVISAO_JANEIRO = MonthDay.of(1, 20);
    static final MonthDay REVISAO_JULHO = MonthDay.of(7, 20);

    /** Variação do diesel que obriga nova tabela: 5%. */
    static final BigDecimal GATILHO_DIESEL = new BigDecimal("0.05");

    @Id
    private int id = ID;

    @Column(nullable = false, length = 200)
    private String norma;

    @Column(nullable = false)
    private LocalDate vigenteDesde;

    @Column(nullable = false, precision = 6, scale = 2)
    private BigDecimal dieselReferencia;

    @Column(precision = 6, scale = 2)
    private BigDecimal dieselObservado;

    private LocalDate dieselObservadoEm;

    @Column(nullable = false)
    private Instant atualizadoEm;

    protected NormaPiso() {
    }

    public NormaPiso(String norma, LocalDate vigenteDesde, BigDecimal dieselReferencia) {
        trocar(norma, vigenteDesde, dieselReferencia);
    }

    /** Nova tabela publicada: o diesel observado antes dela deixa de valer para o gatilho. */
    public final void trocar(String norma, LocalDate vigenteDesde, BigDecimal dieselReferencia) {
        if (norma == null || norma.isBlank()) {
            throw new IllegalArgumentException("Informe a norma da ANTT (ex.: Portaria SUROC nº 22/2026).");
        }
        this.norma = norma.strip();
        this.vigenteDesde = Objects.requireNonNull(vigenteDesde, "Informe desde quando a tabela vale.");
        this.dieselReferencia = positivo(dieselReferencia, "Informe o diesel de referência da norma.");
        this.dieselObservado = null;
        this.dieselObservadoEm = null;
        this.atualizadoEm = Instant.now();
    }

    /** Preço médio do diesel S10 da ANP numa data, para conferir o gatilho de 5%. */
    public void observarDiesel(BigDecimal preco, LocalDate em) {
        this.dieselObservado = positivo(preco, "Informe o preço do diesel.");
        this.dieselObservadoEm = Objects.requireNonNull(em, "Informe a data do preço do diesel.");
        this.atualizadoEm = Instant.now();
    }

    public SituacaoTabelaPiso situacao(LocalDate hoje) {
        LocalDate proximaRevisao = proximaRevisaoDepoisDe(vigenteDesde);
        boolean revisaoVencida = hoje.isAfter(proximaRevisao);
        BigDecimal variacao = variacaoDiesel();
        boolean gatilhoDiesel = variacao != null && variacao.abs().compareTo(GATILHO_DIESEL) >= 0;
        return new SituacaoTabelaPiso(norma, vigenteDesde, dieselReferencia, dieselObservado, dieselObservadoEm,
                variacao, proximaRevisao, revisaoVencida, gatilhoDiesel);
    }

    /** A primeira data-limite (20/01 ou 20/07) depois do início da vigência. */
    static LocalDate proximaRevisaoDepoisDe(LocalDate data) {
        LocalDate julho = REVISAO_JULHO.atYear(data.getYear());
        LocalDate janeiro = REVISAO_JANEIRO.atYear(data.getYear());
        if (data.isBefore(janeiro)) {
            return janeiro;
        }
        if (data.isBefore(julho)) {
            return julho;
        }
        return REVISAO_JANEIRO.atYear(data.getYear() + 1);
    }

    /** (observado − referência) ÷ referência, com 4 casas; null sem diesel observado. */
    private BigDecimal variacaoDiesel() {
        if (dieselObservado == null) {
            return null;
        }
        return dieselObservado.subtract(dieselReferencia).divide(dieselReferencia, 4, RoundingMode.HALF_UP);
    }

    private static BigDecimal positivo(BigDecimal valor, String mensagem) {
        if (valor == null || valor.signum() <= 0) {
            throw new IllegalArgumentException(mensagem);
        }
        return valor;
    }

    public String getNorma() {return norma;}
    public LocalDate getVigenteDesde() {return vigenteDesde;}
    public BigDecimal getDieselReferencia() {return dieselReferencia;}
    public Instant getAtualizadoEm() {return atualizadoEm;}
}

package br.com.fretai.frete.domain;

import br.com.fretai.shared.exception.RegraNegocioException;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * O tempo parado na coleta e na entrega (Lei 11.442/2007, art. 11). O prazo de carga e de descarga é de
 * {@code franquiaHoras} contadas da chegada ao endereço (§§ 5º e 8º); passado ele, cada hora ou fração vale
 * {@code valorToneladaHora} por tonelada de capacidade do veículo (§ 7º). Cobra-se só o que passa da franquia,
 * como a ANTT lê a regra ("tonelada/hora ou fração excedente ao limite de cinco horas", NT SUROC 4102/2026).
 *
 * <p>Capacidade, valor e franquia são fixados na primeira chegada: o reajuste anual não muda a conta de um
 * frete que já está rodando.
 */
@Embeddable
public class Estadia {

    private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm")
            .withZone(ZoneId.of("America/Sao_Paulo"));

    /** De onde veio a capacidade da conta, da melhor para a pior. */
    public enum BaseCapacidade {
        /** A capacidade cadastrada do veículo do frete: o que a lei pede. */
        VEICULO,
        /** O teto do tamanho do veículo (utilitário, van). */
        CATEGORIA,
        /** Caminhão sem capacidade cadastrada: o peso levado, que é menos do que a lei garante. */
        PESO_DA_CARGA
    }

    /**
     * Uma parada: na coleta ou na entrega.
     *
     * @param saida   nula enquanto o motorista ainda está parado
     * @param minutos até a saída, ou até agora
     * @param valor   nulo quando não há capacidade para fazer a conta
     */
    public record Parada(Instant chegada, Instant saida, long minutos, int horasCobradas, BigDecimal valor) {
    }

    /** O que vale para a conta, vindo da configuração. */
    public record Condicoes(BigDecimal valorToneladaHora, int franquiaHoras, double raioMaximoKm) {
    }

    @Column(name = "chegada_coleta_em")
    private Instant chegadaColetaEm;

    @Column(name = "saida_coleta_em")
    private Instant saidaColetaEm;

    @Column(name = "chegada_entrega_em")
    private Instant chegadaEntregaEm;

    @Column(name = "estadia_capacidade_kg")
    private BigDecimal capacidadeKg;

    @Enumerated(EnumType.STRING)
    @Column(name = "estadia_base", length = 20)
    private BaseCapacidade base;

    @Column(name = "estadia_valor_tonelada_hora")
    private BigDecimal valorToneladaHora;

    @Column(name = "estadia_franquia_horas")
    private Integer franquiaHoras;

    /** O que quem contratou deve. Nulo com a conta ainda aberta, ou sem nada a cobrar. */
    @Column(name = "estadia_a_pagar")
    private BigDecimal aPagar;

    protected Estadia() {
    }

    /** Sem nenhuma chegada: o Hibernate devolve nulo quando todas as colunas estão vazias. */
    static Estadia vazia() {
        return new Estadia();
    }

    void chegouNaColeta(Instant quando) {
        if (chegadaColetaEm != null) {
            throw new RegraNegocioException("A chegada na coleta já foi registrada às " + HORA.format(chegadaColetaEm) + ".");
        }
        this.chegadaColetaEm = quando;
    }

    void chegouNaEntrega(Instant quando) {
        if (chegadaEntregaEm != null) {
            throw new RegraNegocioException("A chegada na entrega já foi registrada às " + HORA.format(chegadaEntregaEm) + ".");
        }
        this.chegadaEntregaEm = quando;
    }

    /** A viagem começou, ou o frete foi cancelado: se o motorista tinha marcado a chegada, a espera na coleta termina aqui. */
    void saiuDaColeta(Instant quando) {
        if (chegadaColetaEm != null && saidaColetaEm == null) {
            this.saidaColetaEm = quando;
        }
    }

    /** O frete terminou, e quem contratou paga o tempo parado: daqui em diante o valor não muda. */
    void fecharConta(Instant quando) {
        this.aPagar = total(quando, quando);
    }

    boolean temCondicoes() {
        return valorToneladaHora != null;
    }

    void fixarCondicoes(BigDecimal capacidadeKg, BaseCapacidade base, Condicoes condicoes) {
        this.capacidadeKg = capacidadeKg;
        this.base = capacidadeKg == null ? null : base;
        this.valorToneladaHora = condicoes.valorToneladaHora();
        this.franquiaHoras = condicoes.franquiaHoras();
    }

    /** @return nula se o motorista não marcou a chegada na coleta */
    public Parada coleta(Instant agora) {
        return calcular(chegadaColetaEm, saidaColetaEm, agora);
    }

    /** @param saida a conclusão da entrega (canhoto), ou nula se ainda não terminou */
    public Parada entrega(Instant saida, Instant agora) {
        return calcular(chegadaEntregaEm, saida, agora);
    }

    /**
     * As duas paradas somadas.
     *
     * @param saidaDaEntrega como em {@link #entrega}
     * @return nulo quando não há capacidade para fazer a conta
     */
    public BigDecimal total(Instant saidaDaEntrega, Instant agora) {
        return capacidadeKg == null ? null : valorDe(coleta(agora)).add(valorDe(entrega(saidaDaEntrega, agora)));
    }

    private static BigDecimal valorDe(Parada parada) {
        return parada == null ? BigDecimal.ZERO : parada.valor();
    }

    Parada calcular(Instant chegada, Instant saida, Instant agora) {
        if (chegada == null) {
            return null;
        }
        long minutos = Math.max(0, Duration.between(chegada, saida != null ? saida : agora).toMinutes());
        long excedente = minutos - franquiaHoras * 60L;
        // "Por tonelada/hora ou fração": hora começada conta inteira.
        int horas = excedente <= 0 ? 0 : (int) ((excedente + 59) / 60);
        BigDecimal valor = capacidadeKg == null ? null : capacidadeKg.movePointLeft(3)
                .multiply(valorToneladaHora)
                .multiply(BigDecimal.valueOf(horas))
                .setScale(2, RoundingMode.HALF_UP);
        return new Parada(chegada, saida, minutos, horas, valor);
    }

    public BigDecimal getCapacidadeKg() {return capacidadeKg;}
    public BaseCapacidade getBase() {return base;}
    public BigDecimal getValorToneladaHora() {return valorToneladaHora;}
    public Integer getFranquiaHoras() {return franquiaHoras;}
    public BigDecimal getAPagar() {return aPagar;}
    public Instant getChegadaColetaEm() {return chegadaColetaEm;}
    public Instant getChegadaEntregaEm() {return chegadaEntregaEm;}
}

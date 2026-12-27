package br.com.fretai.pagamento.domain;

import br.com.fretai.empresa.domain.Empresa;
import br.com.fretai.frete.domain.Autor;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.shared.cifra.ChavePixCifrada;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.usuario.domain.Cliente;
import br.com.fretai.usuario.domain.Motorista;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

/**
 * O dinheiro de um frete, do ponto de vista do Fretaí: quanto, em que pé está e
 * os ids no PSP. O dinheiro mesmo fica no PSP.
 *
 * <pre>
 *   PENDENTE ──webhook──▶ RETIDO ──saída──▶ ADIANTAMENTO_LIBERADO ──entrega confirmada──▶ LIBERADO
 *       └──────────────────┴──cancelamento──▶ ESTORNADO
 * </pre>
 *
 * A estadia é outra cobrança do mesmo frete ({@link #daEstadia}), sem parcelas nem espera: PENDENTE → RETIDO → LIBERADO.
 *
 * O PSP também pode devolver o dinheiro por conta própria, em qualquer ponto: ver {@link #registrarEstornoDoPsp()}.
 * E um Pix aceito por ele pode falhar depois, o que volta um passo: ver {@link #desfazerRepasse}.
 */
@Entity
public class Pagamento {

    private static final BigDecimal CEM = BigDecimal.valueOf(100);

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    /** Webhook e job de liberação podem chegar juntos: só um grava. */
    @Version
    private Long versao;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "frete_id")
    private Frete frete;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "contratante_empresa_id")
    private Empresa contratanteEmpresa;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "contratante_cliente_id")
    private Cliente contratanteCliente;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "motorista_id")
    private Motorista motorista;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Finalidade finalidade;

    @Convert(converter = ChavePixCifrada.class)
    @Column(name = "chave_pix_destino", length = 400)
    private String chavePixDestino;

    /** O valor do frete, que vai para o motorista em adiantamento e saldo. No Pix entra também a {@link #taxa}. */
    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal valorTotal;

    /** A taxa do Fretaí, paga por quem contrata no mesmo Pix. A estadia não tem. */
    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal taxa;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal valorAdiantamento;

    /** O que vai para o motorista depois da entrega: diminui se uma contestação procedente dividir o saldo. */
    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal valorSaldo;

    /** A parte do saldo que volta para quem pagou ({@link #dividirSaldo}). */
    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal valorDevolucao;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private StatusPagamento status;

    @Column(nullable = false, length = 20)
    private String gateway;

    @Column(nullable = false, unique = true, length = 100)
    private String cobrancaId;

    // Nome explícito: a estratégia padrão juntaria "copiaECola" em "copiaecola".
    @Column(name = "pix_copia_e_cola", length = 500)
    private String pixCopiaECola;

    @Column(length = 30000)
    private String pixQrCode;

    @Column(nullable = false)
    private Instant vencimento;

    private Instant pagoEm;

    @Column(length = 100)
    private String adiantamentoTransferencia;
    private Instant adiantamentoLiberadoEm;

    /** Preenchido pelo canhoto: antes disso o saldo não sai. Depois, só se ninguém contestar até lá. */
    private Instant saldoLiberavelApos;

    @Column(nullable = false)
    private boolean saldoBloqueado;

    @Column(length = 100)
    private String saldoTransferencia;
    private Instant saldoLiberadoEm;
    private Instant devolvidoEm;
    private Instant estornadoEm;

    @Column(nullable = false)
    private Instant criadoEm;

    protected Pagamento() {
    }

    /**
     * @param adiantamentoPercentual 0 a 100, combinado na proposta aceita
     */
    public Pagamento(Frete frete, BigDecimal valorTotal, BigDecimal adiantamentoPercentual, Instant vencimento,
                     String gateway, GatewayPagamento.CobrancaPix cobranca) {
        this.finalidade = Finalidade.FRETE;
        this.frete = Objects.requireNonNull(frete);
        this.contratanteEmpresa = frete.getEmpresa();
        this.contratanteCliente = frete.getCliente();
        this.motorista = Objects.requireNonNull(frete.getMotorista(), "O frete ainda não tem motorista.");
        this.chavePixDestino = motorista.getChavePix();
        this.valorTotal = valorTotal;
        this.taxa = frete.taxaSobre(valorTotal);
        this.valorAdiantamento = valorTotal.multiply(adiantamentoPercentual).divide(CEM, 2, RoundingMode.HALF_UP);
        this.valorSaldo = valorTotal.subtract(valorAdiantamento);
        this.valorDevolucao = BigDecimal.ZERO;
        this.vencimento = vencimento;
        this.gateway = gateway;
        this.cobrancaId = cobranca.id();
        this.pixCopiaECola = cobranca.copiaECola();
        this.pixQrCode = cobranca.qrCodeBase64();
        this.status = StatusPagamento.PENDENTE;
        this.criadoEm = Instant.now();
    }

    /** A cobrança da estadia: sem adiantamento, o valor inteiro sai de uma vez ({@link Parcela#ESTADIA}). */
    public static Pagamento daEstadia(Frete frete, BigDecimal valor, Instant vencimento, String gateway,
                                      GatewayPagamento.CobrancaPix cobranca) {
        Pagamento pagamento = new Pagamento(frete, valor, BigDecimal.ZERO, vencimento, gateway, cobranca);
        pagamento.finalidade = Finalidade.ESTADIA;
        pagamento.taxa = BigDecimal.ZERO;
        return pagamento;
    }

    /** O que quem contratou paga no Pix. */
    public BigDecimal getValorCobrado() {
        return valorTotal.add(taxa);
    }

    /** O que caiu no PSP cobre a cobrança? Sem o valor não dá para saber, e nada é garantido por suposição. */
    public boolean cobertoPor(BigDecimal valorPago) {
        return valorPago != null && valorPago.compareTo(getValorCobrado()) >= 0;
    }

    /** Webhook do PSP: o Pix caiu. */
    public void confirmarRecebimento(Instant quando) {
        exigir(StatusPagamento.PENDENTE, "Pagamento não está aguardando confirmação.");
        this.status = StatusPagamento.RETIDO;
        this.pagoEm = quando;
    }

    public BigDecimal valorDa(Parcela parcela) {
        return switch (parcela) {
            case ADIANTAMENTO -> valorAdiantamento;
            case SALDO -> valorSaldo;
            // Se o frete volta inteiro, a taxa volta junto.
            case DEVOLUCAO -> devolveTudo() ? getValorCobrado() : valorDevolucao;
            case ESTADIA -> valorTotal;
        };
    }

    /** Esta parcela é a próxima a sair? Para o saldo, não diz se já é a hora: ver {@link #saldoPodeSair}. */
    public boolean aguarda(Parcela parcela) {
        return switch (parcela) {
            case ADIANTAMENTO -> finalidade == Finalidade.FRETE && status == StatusPagamento.RETIDO;
            case ESTADIA -> finalidade == Finalidade.ESTADIA && status == StatusPagamento.RETIDO;
            case SALDO -> status == StatusPagamento.ADIANTAMENTO_LIBERADO;
            // Não depende das outras duas: só de o dinheiro ter entrado e ainda estar lá.
            case DEVOLUCAO -> valorDevolucao.signum() > 0 && devolvidoEm == null && pagoEm != null
                    && status != StatusPagamento.ESTORNADO;
        };
    }

    /** @param transferenciaId nulo quando o adiantamento combinado é zero (nada a transferir) */
    public void registrarAdiantamento(String transferenciaId) {
        exigir(StatusPagamento.RETIDO, "Adiantamento só sai de pagamento retido.");
        this.status = StatusPagamento.ADIANTAMENTO_LIBERADO;
        this.adiantamentoTransferencia = transferenciaId;
        this.adiantamentoLiberadoEm = Instant.now();
    }

    /** O Pix da estadia saiu para o motorista. */
    public void registrarEstadia(String transferenciaId) {
        if (!aguarda(Parcela.ESTADIA)) {
            throw new IllegalStateException("Não há estadia a repassar.");
        }
        this.status = StatusPagamento.LIBERADO;
        this.saldoTransferencia = transferenciaId;
        this.saldoLiberadoEm = Instant.now();
    }

    /**
     * Canhoto recebido: o saldo pode sair depois da janela de contestação. A data sozinha não libera nada:
     * {@link #saldoPodeSair} ainda exige o Pix pago e o adiantamento feito.
     */
    public void agendarLiberacaoSaldo(Instant aPartirDe) {
        if (status == StatusPagamento.LIBERADO || status == StatusPagamento.ESTORNADO) {
            throw new IllegalStateException("Não há saldo a agendar.");
        }
        this.saldoLiberavelApos = aPartirDe;
    }

    /** O recebedor contestou a entrega: o saldo fica parado até um administrador analisar. */
    public void bloquearSaldo() {
        if (status == StatusPagamento.LIBERADO) {
            throw new RegraNegocioException("O saldo já foi liberado; a contestação chegou tarde.");
        }
        this.saldoBloqueado = true;
    }

    /** A entrega foi confirmada: o saldo inteiro volta a poder sair. */
    public void desbloquearSaldo() {
        this.saldoBloqueado = false;
    }

    /**
     * A contestação procede: o administrador diz quanto do saldo ainda vai para o motorista, e o resto volta para
     * quem pagou. As duas partes saem em seguida, cada uma pelo seu caminho.
     *
     * @param parteDoMotorista de zero até o saldo inteiro
     */
    public void dividirSaldo(BigDecimal parteDoMotorista, Autor quem) {
        if (!saldoBloqueado) {
            throw new IllegalStateException("O saldo só é dividido enquanto está parado por uma contestação.");
        }
        if (parteDoMotorista == null) {
            throw new RegraNegocioException("Informe quanto do saldo vai para o motorista.");
        }
        if (parteDoMotorista.signum() < 0 || parteDoMotorista.compareTo(valorSaldo) > 0) {
            throw new RegraNegocioException("O saldo guardado é de " + reais(valorSaldo)
                    + ": não dá para mandar mais que isso ao motorista.");
        }
        this.valorDevolucao = valorSaldo.subtract(parteDoMotorista);
        this.valorSaldo = parteDoMotorista;
        this.saldoBloqueado = false;
        frete.anotar(quem, "Contestação procedente. Do saldo, " + reais(valorSaldo) + " para o motorista e "
                + reais(valorDevolucao) + " de volta para quem contratou."
                + (devolveTudo() && taxa.signum() > 0 ? " A taxa do Fretaí, de " + reais(taxa) + ", também volta." : ""));
    }

    public void registrarDevolucao() {
        if (!aguarda(Parcela.DEVOLUCAO)) {
            throw new IllegalStateException("Não há o que devolver.");
        }
        this.devolvidoEm = Instant.now();
    }

    /** Sem adiantamento e sem nada para o motorista, a devolução é a cobrança inteira, com a taxa. */
    public boolean devolveTudo() {
        return valorDevolucao.compareTo(valorTotal) == 0;
    }

    private static String reais(BigDecimal valor) {
        return NumberFormat.getCurrencyInstance(Locale.of("pt", "BR")).format(valor);
    }

    public boolean saldoPodeSair(Instant agora) {
        return status == StatusPagamento.ADIANTAMENTO_LIBERADO && !saldoBloqueado
                && saldoLiberavelApos != null && !agora.isBefore(saldoLiberavelApos);
    }

    public void registrarSaldo(String transferenciaId) {
        if (!saldoPodeSair(Instant.now())) {
            throw new IllegalStateException("O saldo ainda não pode ser liberado.");
        }
        this.status = StatusPagamento.LIBERADO;
        this.saldoTransferencia = transferenciaId;
        this.saldoLiberadoEm = Instant.now();
    }

    /**
     * O Pix desta parcela não chegou: ela volta a esperar a vez. Se o pagamento já tinha ido adiante
     * (o saldo saiu, o PSP devolveu a cobrança), o estado fica, e {@link #aguarda} responde que não.
     */
    public void desfazerRepasse(Parcela parcela) {
        if (parcela == Parcela.ADIANTAMENTO) {
            this.adiantamentoTransferencia = null;
            this.adiantamentoLiberadoEm = null;
            if (status == StatusPagamento.ADIANTAMENTO_LIBERADO) {
                this.status = StatusPagamento.RETIDO;
            }
            return;
        }
        if (parcela == Parcela.DEVOLUCAO) {
            this.devolvidoEm = null;
            return;
        }
        this.saldoTransferencia = null;
        this.saldoLiberadoEm = null;
        if (status == StatusPagamento.LIBERADO) {
            StatusPagamento anterior = parcela == Parcela.ESTADIA ? StatusPagamento.RETIDO : StatusPagamento.ADIANTAMENTO_LIBERADO;
            this.status = estornadoEm == null ? anterior : StatusPagamento.ESTORNADO;
        }
    }

    /**
     * Um administrador mandou reenviar um Pix que não chegou: a partir daqui o dinheiro vai para a chave que o
     * motorista tem hoje, porque a de quando a cobrança foi gerada pode ser justamente o problema.
     *
     * @return se a chave é outra
     */
    public boolean usarChaveAtualDoMotorista() {
        String atual = motorista.getChavePix();
        if (atual == null) {
            throw new RegraNegocioException("O motorista está sem chave Pix. Peça para ele cadastrar uma no Perfil.");
        }
        boolean trocou = motoristaTrocouAChave();
        this.chavePixDestino = atual;
        return trocou;
    }

    public boolean motoristaTrocouAChave() {
        return !Objects.equals(chavePixParaTransferir(), motorista.getChavePix());
    }

    /** Só antes da saída da carga: depois disso o adiantamento já foi para o motorista. */
    public void estornar() {
        if (status != StatusPagamento.PENDENTE && status != StatusPagamento.RETIDO) {
            throw new IllegalStateException("Não há como estornar: o dinheiro já começou a ser liberado.");
        }
        this.status = StatusPagamento.ESTORNADO;
        this.estornadoEm = Instant.now();
    }

    /**
     * O PSP avisou que o dinheiro voltou para o pagador sem o Fretaí pedir: estorno feito no painel dele ou Pix
     * contestado no banco. Vale mesmo depois do adiantamento, porque sem o dinheiro o saldo não pode sair. Com
     * tudo já liberado, só fica a data: não há mais o que segurar.
     */
    public void registrarEstornoDoPsp() {
        if (status != StatusPagamento.LIBERADO) {
            this.status = StatusPagamento.ESTORNADO;
        }
        this.estornadoEm = Instant.now();
    }

    /** Para o "% de saldos pagos em dia" do perfil da empresa. */
    public boolean pagoEmDia() {
        return pagoEm != null && !pagoEm.isAfter(vencimento);
    }

    private void exigir(StatusPagamento esperado, String mensagem) {
        if (status != esperado) {
            throw new IllegalStateException(mensagem + "");
        }
    }

    public UUID getId() {return id;}
    public Finalidade getFinalidade() {return finalidade;}
    public Frete getFrete() {return frete;}
    public Motorista getMotorista() {return motorista;}

    /**
     * Para onde vão o adiantamento e o saldo: a chave que o motorista tinha quando a cobrança foi gerada.
     * Trocar a chave depois (uma sessão roubada, por exemplo) não desvia o dinheiro deste frete, a não ser que um
     * administrador mande ({@link #usarChaveAtualDoMotorista}). Cobranças de antes desta coluna não a têm e seguem
     * com a chave atual.
     */
    public String chavePixParaTransferir() {
        return chavePixDestino != null ? chavePixDestino : motorista.getChavePix();
    }
    public BigDecimal getValorTotal() {return valorTotal;}
    public BigDecimal getTaxa() {return taxa;}
    public BigDecimal getValorAdiantamento() {return valorAdiantamento;}
    public BigDecimal getValorSaldo() {return valorSaldo;}
    public BigDecimal getValorDevolucao() {return valorDevolucao;}
    public StatusPagamento getStatus() {return status;}
    public String getGateway() {return gateway;}
    public String getCobrancaId() {return cobrancaId;}
    public String getPixCopiaECola() {return pixCopiaECola;}
    public String getPixQrCode() {return pixQrCode;}
    public Instant getVencimento() {return vencimento;}
    public Instant getPagoEm() {return pagoEm;}
    public Instant getAdiantamentoLiberadoEm() {return adiantamentoLiberadoEm;}
    public Instant getSaldoLiberavelApos() {return saldoLiberavelApos;}
    public boolean isSaldoBloqueado() {return saldoBloqueado;}
    public Instant getSaldoLiberadoEm() {return saldoLiberadoEm;}
    public Instant getDevolvidoEm() {return devolvidoEm;}
    public Instant getEstornadoEm() {return estornadoEm;}
    public Instant getCriadoEm() {return criadoEm;}
}

package br.com.fretai.usuario.domain;

import br.com.fretai.shared.cifra.ChavePixCifrada;
import br.com.fretai.shared.seguranca.Papel;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

@Entity
public class Motorista extends Usuario {

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CategoriaVeiculo tipoVeiculo;

    @Column(nullable = false, unique = true, length = 7)
    private String placa;

    /** Categoria no RNTRC. Nula até o motorista declarar: sem ela, não fecha frete de empresa. */
    @Enumerated(EnumType.STRING)
    @Column(length = 3)
    private CategoriaAntt categoriaAntt;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private EnquadramentoFiscal enquadramentoFiscal;

    /** Trabalhar em feriado é escolha do motorista. Começa ligado: a maioria trabalha todo dia. */
    @Column(nullable = false)
    private boolean aceitaFeriado = true;

    protected Motorista() {
    }

    public Motorista(String cpf, String nome, String email, String senhaHash, String telefone,
                     CategoriaVeiculo tipoVeiculo, String placa) {
        super(cpf, nome, email, senhaHash, telefone);
        this.tipoVeiculo = tipoVeiculo;
        this.placa = placa;
    }

    /** Para onde o PSP manda adiantamento e saldo. Sem ela, o frete não pode ser cobrado com garantia. */
    @Convert(converter = ChavePixCifrada.class)
    @Column(length = 400)
    private String chavePix;

    @Override
    public Papel getPapel() {
        return Papel.MOTORISTA;
    }

    /**
     * Aceita CPF, CNPJ, e-mail, telefone (+55...) ou chave aleatória (UUID).
     *
     * @throws IllegalArgumentException se não for nenhum desses formatos
     */
    public void definirChavePix(String chave) {
        String limpa = chave == null ? "" : chave.trim();
        boolean valida = limpa.matches("\\d{11}|\\d{14}")
                || limpa.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")
                || limpa.matches("\\+55\\d{10,11}")
                || limpa.matches("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
        if (!valida || limpa.length() > 77) {
            throw new IllegalArgumentException("Chave Pix inválida. Use CPF, CNPJ, e-mail, +55 com DDD ou chave aleatória.");
        }
        // CPF de outra pessoa como chave é o jeito mais comum de desviar o pagamento de quem fez o frete.
        if (limpa.matches("\\d{11}") && !limpa.equals(getCpf())) {
            throw new IllegalArgumentException("A chave Pix por CPF tem de ser o seu CPF: o pagamento vai para quem fez o frete.");
        }
        this.chavePix = limpa;
    }

    /** Onde o motorista costuma estar: base dos avisos de "frete novo perto de você". */
    private Double baseLatitude;
    private Double baseLongitude;
    private Integer raioInteresseKm;
    /** O CEP que virou essa posição, para a tela mostrar de volta; nulo quando ela veio do GPS. */
    private String baseCep;

    public void definirBase(double latitude, double longitude, int raioKm, String cep) {
        if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            throw new IllegalArgumentException("Coordenadas fora do intervalo válido.");
        }
        if (raioKm < 1 || raioKm > 1000) {
            throw new IllegalArgumentException("O raio de interesse vai de 1 a 1000 km.");
        }
        this.baseLatitude = latitude;
        this.baseLongitude = longitude;
        this.raioInteresseKm = raioKm;
        this.baseCep = cep;
    }

    public String getChavePix() {return chavePix;}
    public Double getBaseLatitude() {return baseLatitude;}
    public Double getBaseLongitude() {return baseLongitude;}
    public Integer getRaioInteresseKm() {return raioInteresseKm;}
    public String getBaseCep() {return baseCep;}

    public void definirAceitaFeriado(boolean aceitaFeriado) {
        this.aceitaFeriado = aceitaFeriado;
    }

    /** Os dois vêm juntos: a habilitação pede a categoria do RNTRC e o jeito de receber. */
    public void definirRegulatorio(CategoriaAntt categoria, EnquadramentoFiscal enquadramento) {
        this.categoriaAntt = java.util.Objects.requireNonNull(categoria, "categoria");
        this.enquadramentoFiscal = java.util.Objects.requireNonNull(enquadramento, "enquadramento");
    }

    public CategoriaAntt getCategoriaAntt() {return categoriaAntt;}
    public EnquadramentoFiscal getEnquadramentoFiscal() {return enquadramentoFiscal;}
    public CategoriaVeiculo getTipoVeiculo() {return tipoVeiculo;}
    public String getPlaca() {return placa;}
    public boolean isAceitaFeriado() {return aceitaFeriado;}
}

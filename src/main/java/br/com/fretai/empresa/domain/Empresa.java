package br.com.fretai.empresa.domain;

import br.com.fretai.shared.exception.RegraNegocioException;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Empresa que publica fretes no marketplace. O CNPJ passa pela mesma validação
 * de dígito verificador da consulta à Receita ({@link EmpresaGateway#normalizarCnpj}),
 * então nenhuma empresa com CNPJ inválido chega ao banco.
 */
@Entity
public class Empresa {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 14)
    private String cnpj;

    @Column(nullable = false)
    private String razaoSocial;

    private String nomeFantasia;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoEmpresa tipo;

    @Column(nullable = false, length = 20)
    private String telefone;

    /** Empresa desativada não publica fretes, mas o histórico continua. */
    @Column(nullable = false)
    private boolean ativa = true;

    @Column(nullable = false)
    private Instant criadoEm;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SituacaoEmpresa situacao;

    /** Desde quando está nesta situação. */
    @Column(nullable = false)
    private Instant situacaoEm;

    /** O administrador que decidiu; nulo enquanto está em análise. */
    private UUID analisadaPor;

    @Column(length = 300)
    private String motivoRecusa;

    protected Empresa() {
    }

    /** @throws IllegalArgumentException se o CNPJ for inválido */
    public Empresa(String cnpj, String razaoSocial, String nomeFantasia, TipoEmpresa tipo, String telefone) {
        this.cnpj = EmpresaGateway.normalizarCnpj(cnpj);
        this.razaoSocial = Objects.requireNonNull(razaoSocial, "Razão social é obrigatória.");
        this.nomeFantasia = nomeFantasia;
        this.tipo = Objects.requireNonNull(tipo, "Tipo da empresa é obrigatório.");
        this.telefone = Objects.requireNonNull(telefone, "Telefone é obrigatório.");
        this.criadoEm = Instant.now();
        mudarPara(SituacaoEmpresa.EM_ANALISE, null, null);
    }

    /** @throws IllegalStateException se já foi decidida */
    public void aprovar(UUID administradorId) {
        exigirSituacao(SituacaoEmpresa.EM_ANALISE, "Este cadastro já foi analisado.");
        mudarPara(SituacaoEmpresa.APROVADA, administradorId, null);
    }

    /** @throws IllegalStateException se já foi decidida */
    public void recusar(UUID administradorId, String motivo) {
        exigirSituacao(SituacaoEmpresa.EM_ANALISE, "Este cadastro já foi analisado.");
        mudarPara(SituacaoEmpresa.RECUSADA, administradorId, Objects.requireNonNull(motivo, "Motivo é obrigatório."));
    }

    /** @throws IllegalStateException se não foi recusada */
    public void pedirNovaAnalise() {
        exigirSituacao(SituacaoEmpresa.RECUSADA, "Só um cadastro recusado pede outra análise.");
        mudarPara(SituacaoEmpresa.EM_ANALISE, null, null);
    }

    /** @throws RegraNegocioException desativada, em análise ou recusada */
    public void exigirQuePublique() {
        if (!ativa) {
            throw new RegraNegocioException("Empresa desativada não pode publicar fretes.");
        }
        if (situacao == SituacaoEmpresa.EM_ANALISE) {
            throw EmpresaNaoAprovadaException.emAnalise();
        }
        if (situacao == SituacaoEmpresa.RECUSADA) {
            throw EmpresaNaoAprovadaException.recusada(motivoRecusa);
        }
    }

    private void exigirSituacao(SituacaoEmpresa esperada, String recusa) {
        if (situacao != esperada) {
            throw new IllegalStateException(recusa);
        }
    }

    private void mudarPara(SituacaoEmpresa nova, UUID administradorId, String motivo) {
        this.situacao = nova;
        this.situacaoEm = Instant.now();
        this.analisadaPor = administradorId;
        this.motivoRecusa = motivo;
    }

    public void atualizar(String nomeFantasia, String telefone) {
        this.nomeFantasia = nomeFantasia;
        this.telefone = Objects.requireNonNull(telefone, "Telefone é obrigatório.");
    }

    public void desativar() {
        this.ativa = false;
    }

    public boolean isAgenciador() {
        return tipo == TipoEmpresa.AGENCIADOR;
    }

    public UUID getId() {return id;}
    public String getCnpj() {return cnpj;}
    public String getRazaoSocial() {return razaoSocial;}
    public String getNomeFantasia() {return nomeFantasia;}
    public TipoEmpresa getTipo() {return tipo;}
    public String getTelefone() {return telefone;}
    public boolean isAtiva() {return ativa;}
    public Instant getCriadoEm() {return criadoEm;}
    public SituacaoEmpresa getSituacao() {return situacao;}
    public boolean isAprovada() {return situacao == SituacaoEmpresa.APROVADA;}
    public Instant getSituacaoEm() {return situacaoEm;}
    public UUID getAnalisadaPor() {return analisadaPor;}
    public String getMotivoRecusa() {return motivoRecusa;}
}

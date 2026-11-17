package br.com.fretai.identidade.domain;

import br.com.fretai.shared.seguranca.Papel;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.UUID;

/** Cada link gerado para a CNH ou a selfie de um cadastro facial: quem, de onde e quando. */
@Entity
public class AcessoIdentidade {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false)
    private UUID verificacaoId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ArquivoIdentidade arquivo;

    @Column(nullable = false)
    private UUID usuarioId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Papel papel;

    @Column(length = 64)
    private String origem;

    @Column(nullable = false)
    private Instant acessadoEm;

    protected AcessoIdentidade() {
    }

    public AcessoIdentidade(UUID verificacaoId, ArquivoIdentidade arquivo, UsuarioLogado quem, String origem) {
        this.verificacaoId = verificacaoId;
        this.arquivo = arquivo;
        this.usuarioId = quem.id();
        this.papel = quem.papel();
        this.origem = origem;
        this.acessadoEm = Instant.now();
    }

    public UUID getVerificacaoId() {return verificacaoId;}
    public ArquivoIdentidade getArquivo() {return arquivo;}
    public UUID getUsuarioId() {return usuarioId;}
    public Papel getPapel() {return papel;}
    public String getOrigem() {return origem;}
    public Instant getAcessadoEm() {return acessadoEm;}
}

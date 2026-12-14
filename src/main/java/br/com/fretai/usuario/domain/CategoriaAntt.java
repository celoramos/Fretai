package br.com.fretai.usuario.domain;

/** Categoria do transportador no RNTRC (Lei 11.442/2007): é a que aparece no certificado da ANTT. */
public enum CategoriaAntt {
    TAC("Transportador Autônomo (TAC)"),
    ETC("Empresa de Transporte (ETC)"),
    CTC("Cooperativa de Transporte (CTC)");

    private final String descricao;

    CategoriaAntt(String descricao) {
        this.descricao = descricao;
    }

    public String getDescricao() {
        return descricao;
    }
}

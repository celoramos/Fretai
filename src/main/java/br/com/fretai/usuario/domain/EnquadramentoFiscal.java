package br.com.fretai.usuario.domain;

/**
 * Como o motorista recebe e recolhe imposto. Decide o que o contratante retém e o documento do pagamento;
 * por isso fica declarado no cadastro, sem cruzar com a categoria do RNTRC: quem confere é o contador.
 */
public enum EnquadramentoFiscal {
    AUTONOMO_PF("Autônomo pessoa física"),
    MEI_CAMINHONEIRO("MEI Caminhoneiro"),
    EMPRESA("Empresa (CNPJ)");

    private final String descricao;

    EnquadramentoFiscal(String descricao) {
        this.descricao = descricao;
    }

    public String getDescricao() {
        return descricao;
    }
}

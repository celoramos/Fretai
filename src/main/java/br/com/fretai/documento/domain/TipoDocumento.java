package br.com.fretai.documento.domain;

/** O que o motorista envia. Os que têm validade vencem, e vencido impede de negociar. */
public enum TipoDocumento {
    /** Carteira de habilitação do motorista. */
    CNH("CNH", true),
    /** Licenciamento do veículo. */
    CRLV("CRLV", true),
    /** Registro Nacional de Transportadores Rodoviários de Cargas (ANTT). */
    RNTRC("RNTRC", true),
    /** Seguro obrigatório de responsabilidade civil do transportador (Lei 14.599/2023). */
    APOLICE_RCTRC("Apólice RCTR-C", true),
    /** Seguro obrigatório contra desaparecimento de carga (Lei 14.599/2023). */
    APOLICE_RCDC("Apólice RC-DC", true),
    /** Seguro obrigatório de responsabilidade civil por danos a terceiros (Lei 14.599/2023). */
    APOLICE_RCV("Apólice RC-V", true),
    /** Outros comprovantes (ex.: comprovante de residência). */
    COMPROVANTE("Comprovante", false);

    private final String descricao;
    private final boolean temValidade;

    TipoDocumento(String descricao, boolean temValidade) {
        this.descricao = descricao;
        this.temValidade = temValidade;
    }

    public String getDescricao() {
        return descricao;
    }

    public boolean isTemValidade() {
        return temValidade;
    }
}

package br.com.fretai.empresa.domain;

/** O que o administrador achou do cadastro. Só a aprovada publica fretes. */
public enum SituacaoEmpresa {
    EM_ANALISE,
    APROVADA,
    /** A empresa lê o motivo e pode pedir outra análise. */
    RECUSADA
}

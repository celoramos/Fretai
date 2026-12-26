package br.com.fretai.notificacao.domain;

/** Cada tipo vira um template aprovado no WhatsApp Business (nome configurável). */
public enum TipoNotificacao {
    FRETE_PERTO,
    PROPOSTA_RECEBIDA,
    /** Para o motorista: quem contratou não quis a proposta dele. */
    PROPOSTA_RECUSADA,
    FRETE_ACEITO,
    /** Para o contratante: o motorista topou, falta o Pix. */
    MOTORISTA_ACEITOU,
    /** Para o contratante: o motorista do frete saiu dele. */
    MOTORISTA_DESISTIU,
    /** Para o motorista do frete e para quem tinha proposta em aberto. */
    FRETE_CANCELADO,
    FRETES_DE_RETORNO,
    PAGAMENTO_RETIDO,
    SALDO_LIBERADO,
    /** Para o contratante, na entrega: quanto deu o tempo parado. */
    ESTADIA_A_PAGAR,
    /** Para o motorista: o Pix da estadia saiu. */
    ESTADIA_PAGA,
    /** Para o motorista: conferir a chave Pix. */
    PIX_NAO_CHEGOU,
    /** Para o motorista: passou a receber em outra chave; se não foi ele, dá tempo de agir. */
    CHAVE_PIX_TROCADA,
    /** Para o suporte: há um Pix parado na fila do painel. */
    PIX_PARADO,
    /** Para a empresa nova: já pode publicar. */
    EMPRESA_APROVADA,
    /** Para a empresa nova, com o motivo: pode pedir outra análise. */
    EMPRESA_RECUSADA,
    ENTREGA_REGISTRADA,
    /** Para o motorista: o saldo fica parado até a decisão. */
    ENTREGA_CONTESTADA,
    /** Para o motorista e para o contratante, com quanto do saldo ficou com cada um. */
    CONTESTACAO_DECIDIDA,
    SAIDA_NAO_CONFERIDA,
    /** Para o motorista: já pode negociar. */
    ROSTO_CONFERIDO,
    /** Para o motorista, com o motivo: pode mandar de novo. */
    ROSTO_RECUSADO,
    DOCUMENTO_RECUSADO,
    DOCUMENTO_VENCENDO,
    OCORRENCIA_ABERTA,
    OCORRENCIA_RESOLVIDA
}

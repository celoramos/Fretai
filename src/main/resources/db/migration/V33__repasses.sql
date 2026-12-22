-- Cada Pix que sai para o motorista. A linha é gravada antes de chamar o PSP, e o id dela vai como referência da
-- transferência: se a resposta se perder, dá para perguntar ao PSP se aquele Pix saiu, em vez de mandar outro.
CREATE TABLE repasse (
    id               UUID PRIMARY KEY,
    pagamento_id     UUID NOT NULL REFERENCES pagamento (id),
    parcela          VARCHAR(20) NOT NULL,
    valor            NUMERIC(12, 2) NOT NULL,
    status           VARCHAR(20) NOT NULL,
    transferencia_id VARCHAR(100),
    criado_em        TIMESTAMP WITH TIME ZONE NOT NULL,
    tentado_em       TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_repasse_parcela UNIQUE (pagamento_id, parcela),
    CONSTRAINT uq_repasse_transferencia UNIQUE (transferencia_id)
);

-- Cada comprovante de renda emitido fica registrado: o banco confere pelo código o período e o total,
-- sem login, e o número não muda depois de impresso.
CREATE TABLE comprovante_renda (
    id              UUID PRIMARY KEY,
    codigo          VARCHAR(12)    NOT NULL UNIQUE,
    motorista_id    UUID           NOT NULL REFERENCES motorista (id),
    periodo_inicio  DATE           NOT NULL,
    periodo_fim     DATE           NOT NULL,
    total           NUMERIC(12, 2) NOT NULL,
    fretes          INTEGER        NOT NULL,
    emitido_em      TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_comprovante_renda_motorista ON comprovante_renda (motorista_id);

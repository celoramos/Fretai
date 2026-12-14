-- Ocorrência na estrada: quebra, acidente, roubo ou divergência na entrega. Enquanto aberta, o saldo do
-- motorista não sai (PagamentoService.liberarSaldo confere), e o suporte resolve pelo painel do administrador.
CREATE TABLE ocorrencia (
    id            UUID PRIMARY KEY,
    frete_id      UUID          NOT NULL REFERENCES frete (id),
    tipo          VARCHAR(30)   NOT NULL,
    descricao     VARCHAR(1000) NOT NULL,
    aberta_por    UUID          NOT NULL,
    papel_de_quem_abriu VARCHAR(20) NOT NULL,
    latitude      DOUBLE PRECISION,
    longitude     DOUBLE PRECISION,
    aberta_em     TIMESTAMP WITH TIME ZONE NOT NULL,
    resolvida_em  TIMESTAMP WITH TIME ZONE,
    resolvida_por UUID,
    resolucao     VARCHAR(1000)
);
CREATE INDEX ix_ocorrencia_frete ON ocorrencia (frete_id);
CREATE INDEX ix_ocorrencia_resolvida_em ON ocorrencia (resolvida_em);

-- Cadastro facial do motorista: a selfie com prova de vida comparada com a foto da CNH.
-- A selfie só fica guardada enquanto um administrador não decide a revisão; o rosto do cadastro
-- (embedding) fica cifrado pela aplicação, nunca aberto no banco. Guardamos o resultado e as notas.
CREATE TABLE verificacao_identidade (
    id                UUID PRIMARY KEY,
    motorista_id      UUID             NOT NULL REFERENCES motorista (id),
    status            VARCHAR(20)      NOT NULL,
    similaridade      DOUBLE PRECISION,
    confianca_vida    DOUBLE PRECISION NOT NULL,
    provedor          VARCHAR(20)      NOT NULL,
    chave_cnh         VARCHAR(300)     NOT NULL,
    chave_selfie      VARCHAR(300),
    embedding_cifrado VARCHAR(4096),
    decidido_por      UUID,
    decidido_em       TIMESTAMP WITH TIME ZONE,
    motivo_recusa     VARCHAR(300),
    criado_em         TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_verificacao_identidade_motorista ON verificacao_identidade (motorista_id, criado_em);
CREATE INDEX idx_verificacao_identidade_status ON verificacao_identidade (status, criado_em);

-- Quem abriu a CNH ou a selfie de um cadastro facial (LGPD: dado pessoal sensível de terceiro).
CREATE TABLE acesso_identidade (
    id             UUID PRIMARY KEY,
    verificacao_id UUID        NOT NULL REFERENCES verificacao_identidade (id),
    arquivo        VARCHAR(10) NOT NULL,
    usuario_id     UUID        NOT NULL,
    papel          VARCHAR(20) NOT NULL,
    origem         VARCHAR(64),
    acessado_em    TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_acesso_identidade ON acesso_identidade (verificacao_id, acessado_em);

-- Cada selfie da saída, aprovada ou não. Falha técnica (serviço fora do ar) também conta: é o que deixa o
-- contratante liberar a saída na mão.
CREATE TABLE conferencia_saida (
    id             UUID PRIMARY KEY,
    frete_id       UUID    NOT NULL REFERENCES frete (id),
    motorista_id   UUID    NOT NULL REFERENCES motorista (id),
    aprovada       BOOLEAN NOT NULL,
    falha_tecnica  BOOLEAN NOT NULL,
    similaridade   DOUBLE PRECISION,
    confianca_vida DOUBLE PRECISION,
    criado_em      TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_conferencia_saida_frete ON conferencia_saida (frete_id, criado_em);

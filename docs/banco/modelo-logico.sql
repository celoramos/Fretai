CREATE TABLE motorista (
    cnh       CHAR(11)     NOT NULL,
    nome      VARCHAR(120) NOT NULL,
    cpf       CHAR(11)     NOT NULL,
    email     VARCHAR(160) NOT NULL,
    telefone  VARCHAR(15)  NOT NULL,
    senha     VARCHAR(255) NOT NULL,   -- hash (BCrypt), nunca a senha em texto

    CONSTRAINT pk_motorista       PRIMARY KEY (cnh),
    CONSTRAINT uq_motorista_cpf   UNIQUE (cpf),
    CONSTRAINT uq_motorista_email UNIQUE (email),
    CONSTRAINT ck_motorista_cnh   CHECK (cnh ~ '^[0-9]{11}$'),
    CONSTRAINT ck_motorista_cpf   CHECK (cpf ~ '^[0-9]{11}$')
);

-- ---------------------------------------------------------------------
-- Veiculo  (Motorista possui Veiculo)
-- ---------------------------------------------------------------------
CREATE TABLE veiculo (
    placa          CHAR(7)       NOT NULL,   -- ABC1234 ou Mercosul ABC1D23
    tipo           VARCHAR(30)   NOT NULL,
    capacidade_kg  NUMERIC(10,2) NOT NULL,
    cnh_motorista  CHAR(11)      NOT NULL,

    CONSTRAINT pk_veiculo            PRIMARY KEY (placa),
    CONSTRAINT fk_veiculo_motorista  FOREIGN KEY (cnh_motorista)
        REFERENCES motorista (cnh) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT ck_veiculo_placa      CHECK (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
    CONSTRAINT ck_veiculo_capacidade CHECK (capacidade_kg > 0)
);

CREATE INDEX idx_veiculo_motorista ON veiculo (cnh_motorista);

-- ---------------------------------------------------------------------
-- Cliente
-- ---------------------------------------------------------------------
CREATE TABLE cliente (
    cpf       CHAR(11)     NOT NULL,
    nome      VARCHAR(120) NOT NULL,
    email     VARCHAR(160) NOT NULL,
    senha     VARCHAR(255) NOT NULL,   -- hash (BCrypt)
    telefone  VARCHAR(15)  NOT NULL,

    CONSTRAINT pk_cliente       PRIMARY KEY (cpf),
    CONSTRAINT uq_cliente_email UNIQUE (email),
    CONSTRAINT ck_cliente_cpf   CHECK (cpf ~ '^[0-9]{11}$')
);

-- ---------------------------------------------------------------------
-- Endereco
-- ---------------------------------------------------------------------
CREATE TABLE endereco (
    id_endereco  INTEGER GENERATED ALWAYS AS IDENTITY,
    cep          CHAR(8)      NOT NULL,
    logradouro   VARCHAR(150) NOT NULL,
    numero       VARCHAR(10)  NOT NULL,   -- texto para aceitar "S/N"
    cidade       VARCHAR(80)  NOT NULL,
    estado       CHAR(2)      NOT NULL,

    CONSTRAINT pk_endereco        PRIMARY KEY (id_endereco),
    CONSTRAINT ck_endereco_cep    CHECK (cep ~ '^[0-9]{8}$'),
    CONSTRAINT ck_endereco_estado CHECK (estado IN (
        'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA',
        'PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'))
);

-- ---------------------------------------------------------------------
-- Frete  (Cliente solicita, Veiculo detem, Endereco possui)
-- ---------------------------------------------------------------------
CREATE TABLE frete (
    id_frete             INTEGER GENERATED ALWAYS AS IDENTITY,
    peso_carga           NUMERIC(10,2) NOT NULL,   -- kg
    distancia            NUMERIC(10,2) NOT NULL,   -- km
    valor                NUMERIC(12,2) NOT NULL,   -- R$
    status               VARCHAR(20)   NOT NULL DEFAULT 'SOLICITADO',
    motivo_cancelamento  VARCHAR(500),
    cpf_cliente          CHAR(11)      NOT NULL,
    placa_veiculo        CHAR(7)       NOT NULL,
    id_endereco          INTEGER       NOT NULL,

    CONSTRAINT pk_frete           PRIMARY KEY (id_frete),
    CONSTRAINT fk_frete_cliente   FOREIGN KEY (cpf_cliente)
        REFERENCES cliente (cpf)          ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_frete_veiculo   FOREIGN KEY (placa_veiculo)
        REFERENCES veiculo (placa)        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_frete_endereco  FOREIGN KEY (id_endereco)
        REFERENCES endereco (id_endereco) ON DELETE RESTRICT,
    CONSTRAINT ck_frete_peso      CHECK (peso_carga > 0),
    CONSTRAINT ck_frete_distancia CHECK (distancia > 0),
    CONSTRAINT ck_frete_valor     CHECK (valor >= 0),
    CONSTRAINT ck_frete_status    CHECK (status IN (
        'SOLICITADO','ACEITO','EM_TRANSITO','ENTREGUE','CANCELADO')),
    -- motivo é obrigatório no cancelamento e proibido fora dele
    CONSTRAINT ck_frete_motivo    CHECK (
        (status = 'CANCELADO' AND motivo_cancelamento IS NOT NULL
                              AND btrim(motivo_cancelamento) <> '')
        OR (status <> 'CANCELADO' AND motivo_cancelamento IS NULL))
);

-- O Postgres não cria índice sozinho para FK: sem eles, buscar os fretes
-- de um cliente ou apagar um veículo varre a tabela inteira.
CREATE INDEX idx_frete_cliente  ON frete (cpf_cliente);
CREATE INDEX idx_frete_veiculo  ON frete (placa_veiculo);
CREATE INDEX idx_frete_endereco ON frete (id_endereco);

COMMIT;

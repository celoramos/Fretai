-- Quanto sai na partida para quem aceita o valor do anúncio, sem negociar. Até aqui o aceite direto era sempre 0%,
-- e o motorista só descobria depois de fechar. Anúncio antigo continua valendo 0%.
ALTER TABLE frete ADD COLUMN adiantamento_anunciado NUMERIC(5, 2) DEFAULT 0 NOT NULL
    CHECK (adiantamento_anunciado BETWEEN 0 AND 100);

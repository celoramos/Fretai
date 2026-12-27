-- A taxa do Fretaí é um percentual do valor combinado, somado no mesmo Pix e pago por quem contrata: o motorista
-- recebe o combinado inteiro. Fica gravada no frete porque a configuração pode mudar com ele já publicado.
ALTER TABLE frete ADD COLUMN taxa_percentual NUMERIC(5, 2) DEFAULT 0 NOT NULL
    CHECK (taxa_percentual BETWEEN 0 AND 100);

-- O que o Pix cobra é valor_total + taxa. A estadia não tem taxa.
ALTER TABLE pagamento ADD COLUMN taxa NUMERIC(12, 2) DEFAULT 0 NOT NULL CHECK (taxa >= 0);

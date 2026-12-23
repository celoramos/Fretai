-- O PSP aceita o Pix e só depois conta se ele chegou. O que falhou fica gravado, e a nova tentativa é outra linha, com
-- outra referência: a antiga já está presa a uma transferência que não deu certo.
ALTER TABLE repasse ADD COLUMN tentativa INTEGER DEFAULT 1 NOT NULL;
ALTER TABLE repasse ADD COLUMN motivo_falha VARCHAR(500);
ALTER TABLE repasse DROP CONSTRAINT uq_repasse_parcela;
ALTER TABLE repasse ADD CONSTRAINT uq_repasse_tentativa UNIQUE (pagamento_id, parcela, tentativa);

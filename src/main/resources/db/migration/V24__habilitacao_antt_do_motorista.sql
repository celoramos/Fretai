-- Como o motorista está inscrito no RNTRC e como recebe: a habilitação para frete de empresa pede os dois.
ALTER TABLE motorista ADD COLUMN categoria_antt VARCHAR(3);
ALTER TABLE motorista ADD COLUMN enquadramento_fiscal VARCHAR(20);

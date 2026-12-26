-- Empresa nova passa por um administrador antes do primeiro frete: CNPJ ativo na Receita não prova que quem
-- cadastrou é da empresa. As que já estavam aqui continuam publicando.
ALTER TABLE empresa ADD COLUMN situacao VARCHAR(20) DEFAULT 'APROVADA' NOT NULL;
ALTER TABLE empresa ALTER COLUMN situacao DROP DEFAULT;
-- Desde quando está nesta situação: põe a fila em ordem de chegada.
ALTER TABLE empresa ADD COLUMN situacao_em TIMESTAMP WITH TIME ZONE;
UPDATE empresa SET situacao_em = criado_em;
ALTER TABLE empresa ALTER COLUMN situacao_em SET NOT NULL;
-- O administrador que decidiu; nulo em análise e nas que já estavam aqui.
ALTER TABLE empresa ADD COLUMN analisada_por UUID;
ALTER TABLE empresa ADD COLUMN motivo_recusa VARCHAR(300);

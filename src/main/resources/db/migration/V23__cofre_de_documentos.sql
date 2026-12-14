-- Cofre de documentos do motorista: CNH, CRLV, RNTRC e apólices com data de validade.
-- 1) O documento pode ir para o cofre do motorista, sem frete: enviado uma vez, vale para todos os
--    fretes (o contratante vê depois do aceite). Os enviados para um frete continuam como antes.
-- 2) valido_ate: o administrador lê a validade no documento ao verificar. Documento vencido impede
--    o motorista de negociar até ele enviar um em dia.
-- 3) aviso_vencimento_em: quando o motorista foi avisado de que o documento está para vencer.
ALTER TABLE documento ALTER COLUMN frete_id DROP NOT NULL;
ALTER TABLE documento ADD COLUMN valido_ate DATE;
ALTER TABLE documento ADD COLUMN aviso_vencimento_em TIMESTAMP WITH TIME ZONE;
CREATE INDEX idx_documento_validade ON documento (valido_ate);

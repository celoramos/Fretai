-- Entregas registradas antes de o Pix ser pago (ou com o PSP fora do ar) ficavam sem a data do saldo, e o job
-- nunca as encontrava. A data é a do canhoto: o fim do prazo de contestação.
UPDATE pagamento
SET saldo_liberavel_apos = (SELECT c.contestacao_ate FROM canhoto c WHERE c.frete_id = pagamento.frete_id)
WHERE saldo_liberavel_apos IS NULL
  AND status IN ('PENDENTE', 'RETIDO', 'ADIANTAMENTO_LIBERADO')
  AND EXISTS (SELECT 1 FROM canhoto c WHERE c.frete_id = pagamento.frete_id);

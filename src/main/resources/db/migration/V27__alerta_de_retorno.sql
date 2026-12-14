-- Quando o motorista foi avisado de frete de volta perto de onde vai descarregar (uma vez por frete).
ALTER TABLE frete ADD COLUMN retorno_avisado_em TIMESTAMP WITH TIME ZONE;

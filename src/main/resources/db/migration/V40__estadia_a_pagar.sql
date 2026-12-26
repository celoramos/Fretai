-- Quanto quem contratou deve pelo tempo parado, gravado quando a conta fecha: na entrega ou, com o motorista já
-- parado na coleta, no cancelamento por quem contratou. Nulo: conta aberta, ou ninguém deve nada.
ALTER TABLE frete ADD COLUMN estadia_a_pagar NUMERIC(12, 2);

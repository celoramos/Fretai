-- O contratante pode pedir a selfie do motorista na saída da carga. Os fretes que já existem nascem sem a
-- exigência: ninguém fica preso no pátio por uma regra que não existia quando fechou o frete.
ALTER TABLE frete ADD COLUMN exigir_rosto_saida BOOLEAN NOT NULL DEFAULT FALSE;

-- O e-mail do cadastro é confirmado por um link. Quem entra com o Google já provou que o e-mail é dele; os outros
-- cadastros confirmam pelo link antes do próximo frete.
ALTER TABLE usuario ADD COLUMN email_confirmado_em TIMESTAMP WITH TIME ZONE;
UPDATE usuario SET email_confirmado_em = criado_em WHERE google_sub IS NOT NULL;

-- A mesma tabela guarda os dois links que saem por e-mail; um não serve no lugar do outro.
ALTER TABLE token_senha ADD COLUMN finalidade VARCHAR(10) NOT NULL DEFAULT 'SENHA';

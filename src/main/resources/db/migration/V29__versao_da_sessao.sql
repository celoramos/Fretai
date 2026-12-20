-- O access token carrega esta versão. Trocar a senha (ou detectar uma sessão copiada) soma um, e todo token
-- emitido antes deixa de valer na hora, sem esperar os 15 minutos da validade dele.
ALTER TABLE usuario ADD COLUMN versao_sessao INTEGER NOT NULL DEFAULT 0;

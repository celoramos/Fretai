-- Separa o token que foi trocado pelo seguinte (uso normal) do que caiu por saída ou senha nova. Só o primeiro,
-- quando volta muito depois da troca, é sinal de sessão copiada.
ALTER TABLE refresh_token ADD COLUMN trocado_em TIMESTAMP WITH TIME ZONE;

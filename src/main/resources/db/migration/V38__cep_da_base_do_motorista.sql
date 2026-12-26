-- A busca de fretes abre com o CEP do perfil. Até aqui só a posição dele no mapa era guardada. Nulo: base pelo GPS,
-- ou definida antes desta coluna.
ALTER TABLE motorista ADD COLUMN base_cep VARCHAR(9);

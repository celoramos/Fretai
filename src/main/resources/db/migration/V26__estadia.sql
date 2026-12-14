-- Estadia (Lei 11.442/2007, art. 11, §§ 5º a 8º): o motorista registra pelo GPS a chegada à coleta e à entrega.
-- Passadas as horas livres, cada hora ou fração vale R$ por tonelada de capacidade do veículo.
-- A saída da entrega é o concluido_em que o frete já tem.
ALTER TABLE frete ADD COLUMN chegada_coleta_em TIMESTAMP WITH TIME ZONE;
ALTER TABLE frete ADD COLUMN saida_coleta_em TIMESTAMP WITH TIME ZONE;
ALTER TABLE frete ADD COLUMN chegada_entrega_em TIMESTAMP WITH TIME ZONE;
-- Fixados na primeira chegada: o reajuste da ANTT em abril não muda a conta de um frete em andamento.
ALTER TABLE frete ADD COLUMN estadia_capacidade_kg NUMERIC(8, 0);
ALTER TABLE frete ADD COLUMN estadia_base VARCHAR(20);
ALTER TABLE frete ADD COLUMN estadia_valor_tonelada_hora NUMERIC(8, 2);
ALTER TABLE frete ADD COLUMN estadia_franquia_horas INTEGER;

-- O § 7º manda contar pela capacidade do veículo, não pelo peso que ele leva. Opcional: sem ela, vale a
-- capacidade do tamanho (utilitário, van) ou, no caminhão, o peso da carga.
ALTER TABLE veiculo ADD COLUMN capacidade_kg INTEGER;

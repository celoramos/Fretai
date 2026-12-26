-- O mapa nem sempre acha o número: às vezes só a rua, às vezes só o centro da cidade. A chegada e o canhoto conferem o
-- GPS contra esse ponto, então precisam saber a folga dele. Nula: sem coordenadas, ou frete de antes desta coluna.
ALTER TABLE frete ADD COLUMN ponto_coleta_precisao  VARCHAR(10);
ALTER TABLE frete ADD COLUMN ponto_entrega_precisao VARCHAR(10);

-- A V32.1 deixava uma cobrança valendo por frete, e a da estadia nasce com a do frete ainda valendo. Agora é uma de cada
-- finalidade. Só no PostgreSQL: o H2 dos testes não tem índice parcial.
DROP INDEX uq_pagamento_vigente;
CREATE UNIQUE INDEX uq_pagamento_vigente ON pagamento (frete_id, finalidade) WHERE status <> 'ESTORNADO';

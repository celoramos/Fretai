-- Um frete tem no máximo uma cobrança valendo; as estornadas ficam no histórico. O serviço já trava o frete antes de
-- cobrar, e o banco garante. Só no PostgreSQL: o H2 dos testes não tem índice parcial.
CREATE UNIQUE INDEX uq_pagamento_vigente ON pagamento (frete_id) WHERE status <> 'ESTORNADO';

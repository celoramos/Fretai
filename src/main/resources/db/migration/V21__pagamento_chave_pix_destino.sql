-- A chave Pix do motorista no momento em que a cobrança foi gerada. O adiantamento e o saldo vão para ela,
-- e não para a chave atual: trocar a chave depois (uma sessão roubada, por exemplo) não desvia este frete.
-- Nula nas cobranças anteriores, que seguem com a chave atual do motorista.
ALTER TABLE pagamento ADD COLUMN chave_pix_destino VARCHAR(77);

-- Contestação procedente: o administrador diz quanto do saldo vai para o motorista, e o resto volta para quem pagou.
-- valor_saldo passa a ser só a parte do motorista: total = adiantamento + saldo + devolução.
-- O envio da devolução fica em repasse, com parcela = 'DEVOLUCAO': a mesma intenção gravada antes, as mesmas tentativas.
ALTER TABLE pagamento ADD COLUMN valor_devolucao NUMERIC(12, 2) DEFAULT 0 NOT NULL;
ALTER TABLE pagamento ADD COLUMN devolvido_em TIMESTAMP WITH TIME ZONE;

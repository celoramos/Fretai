-- A estadia é cobrada à parte, depois da entrega: outro Pix, para o motorista receber inteiro e na hora. É a mesma tabela
-- porque o caminho do dinheiro é o mesmo (cobrança, webhook, repasse com novas tentativas); a finalidade separa os dois.
ALTER TABLE pagamento ADD COLUMN finalidade VARCHAR(10) DEFAULT 'FRETE' NOT NULL;

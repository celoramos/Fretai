# Pôr o Fretaí no ar

Um servidor Linux com Docker roda tudo: site, app, API, conferência de rosto e banco. O certificado HTTPS sai e se renova sozinho.

**O que ter em mãos:** um servidor (sugestão de partida: 2 vCPU, 4 GB de memória e 40 GB de disco), um domínio, um serviço de e-mail com SMTP e a chave do Asaas.

> A API só aceita o **sandbox** do Asaas, com dinheiro de teste. Isso é de propósito, até a conferência no sandbox e o contrato de custódia ([Pendente](../README.md#pendente)).

## Primeira vez

1. No painel do domínio, aponte para o IP do servidor três registros A: `@`, `www` e `app`. No firewall, abra as portas 80 e 443.
2. No servidor, com o [Docker](https://docs.docker.com/engine/install/) instalado:

   ```bash
   git clone https://github.com/celoramos/Fretai.git
   cd Fretai/deploy
   ./preparar.sh seudominio.com.br
   ```

3. Guarde uma cópia da `FRETAI_DADOS_CHAVE` do `.env` fora do servidor. Sem ela, os CPFs e as chaves Pix do banco não abrem.
4. Preencha no `.env` a parte "Você preenche".
5. Suba:

   ```bash
   docker compose up -d --build --wait
   ```

   O site abre em `https://seudominio.com.br` e o app em `https://app.seudominio.com.br`. Se a API não subir, `docker compose logs app` diz qual valor falta.

6. No painel do Asaas, crie o webhook de cobranças e transferências para `https://app.seudominio.com.br/api/webhooks/pagamentos`, com o `ASAAS_WEBHOOK_TOKEN` do `.env` como token de autenticação.
7. Entre no app com o e-mail do administrador. As empresas novas esperam a aprovação em `/admin/empresas`.

## Backup todo dia

```bash
crontab -e
0 3 * * * /caminho/do/Fretai/deploy/backup.sh /caminho/dos/backups
```

Leve as cópias para fora do servidor: um disco perdido leva o backup junto. Para restaurar:

```bash
docker compose stop app
docker compose exec -T postgres dropdb -U fretai fretai
docker compose exec -T postgres createdb -U fretai fretai
docker compose exec -T postgres pg_restore -U fretai -d fretai --exit-on-error < banco-AAAA-MM-DD-HHMMSS.dump
docker compose run --rm -T --no-deps --entrypoint tar app -C /dados -xzf - < documentos-AAAA-MM-DD-HHMMSS.tar.gz
docker compose up -d --wait
```

## Versão nova

```bash
./backup.sh
git pull
docker compose up -d --build --wait
```

As mudanças do banco rodam sozinhas na subida e não têm volta: para voltar a versão, restaure o backup.

## Conferir o pacote

`./testar.sh` sobe tudo com valores de mentira, confere o site, o app, a API, o cookie da sessão, o backup e a reinicialização, e apaga o que criou. O CI roda em todo PR. Não use no servidor de verdade: ele se recusa a rodar onde já existe um `.env`.

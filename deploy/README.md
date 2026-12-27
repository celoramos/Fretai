# Pôr o Fretaí no ar

Um servidor Linux com Docker roda tudo: site, app, API, conferência de rosto e banco. O certificado HTTPS sai e se renova sozinho.

**O que ter em mãos:** um servidor (sugestão de partida: 2 vCPU, 4 GB de memória e 40 GB de disco), um domínio, um serviço de e-mail com SMTP e a chave do Asaas.

> O Fretaí sobe no **sandbox** do Asaas, com dinheiro de teste. Cobrar de verdade é uma chave à parte: [Dinheiro de verdade](#dinheiro-de-verdade).

## Antes: os dados da empresa

A Privacidade, os Termos e o rodapé do site saem de [`frontend/src/empresa.json`](../frontend/src/empresa.json), os mesmos no site e no app. Campo vazio aparece na página como "Falta preencher". Preencha no seu computador e mande para a `main`: o CI recusa CNPJ, e-mail ou data errados.

| Campo | O que é |
|---|---|
| `razaoSocial`, `cnpj`, `endereco` | quem opera o Fretaí. O Decreto 7.962/2013 pede os três à vista no site, com o `email` |
| `email`, `encarregado` | contato para pedidos sobre dados pessoais e nome do encarregado (DPO) |
| `respostaEmDias` | prazo para responder a esses pedidos; a LGPD dá até 15 dias |
| `hospedagem`, `servicoDeEmail` | empresa do servidor, que guarda também os arquivos, e a que manda os e-mails |
| `prazosDeGuarda` | por quanto tempo cada dado fica guardado, um parágrafo por item. O sistema ainda não apaga sozinho no fim do prazo |
| `responsabilidade` | o texto do advogado sobre carga, atraso e dano, um parágrafo por item |
| `avisoDeMudanca` | uma frase: como quem já tem conta fica sabendo de uma mudança nos termos |
| `foro` | cidade e estado |
| `revisadoPorAdvogado` | `true` tira o aviso de rascunho das duas páginas |
| `privacidadeAtualizadaEm`, `termosAtualizadosEm` | a data no topo de cada página: mude quando o texto dela mudar |

## Primeira vez

1. No painel do domínio, aponte para o IP do servidor três registros A: `@`, `www` e `app`. No firewall, abra as portas 80 e 443.
2. No servidor, com o [Docker](https://docs.docker.com/engine/install/) instalado, crie uma chave que só lê este repositório (com ele privado, o servidor não baixa sem ela):

   ```bash
   ssh-keygen -t ed25519 -N '' -f ~/.ssh/id_ed25519
   cat ~/.ssh/id_ed25519.pub
   ```

   Cole a linha que apareceu no GitHub, em Settings → Deploy keys → Add deploy key, sem marcar "Allow write access". Depois:

   ```bash
   git clone git@github.com:celoramos/Fretai.git
   cd Fretai/deploy
   ./preparar.sh seudominio.com.br
   ```

3. Guarde uma cópia da `FRETAI_DADOS_CHAVE` do `.env` fora do servidor. Sem ela, os CPFs e as chaves Pix do banco não abrem.
4. Preencha no `.env` a parte "Você preenche", com a taxa do Fretaí: ela entra no Pix e nos Termos de uso.
5. Suba:

   ```bash
   docker compose up -d --build --wait
   ```

   O site abre em `https://seudominio.com.br` e o app em `https://app.seudominio.com.br`. Se a API não subir, `docker compose logs app` diz qual valor falta.

6. No painel do Asaas, crie o webhook de cobranças e transferências para `https://app.seudominio.com.br/api/webhooks/pagamentos`, com o `ASAAS_WEBHOOK_TOKEN` do `.env` como token de autenticação.
7. Entre no app com o e-mail do administrador. As empresas novas esperam a aprovação em `/admin/empresas`.

Mudou o `.env` ou o `empresa.json`: rode o comando do passo 5 de novo. Taxa nova vale para o frete publicado ou editado depois dela; o que já estava publicado fica com a antiga.

Os avisos por WhatsApp são opcionais: [passo a passo e textos dos modelos](whatsapp.md).

## Dinheiro de verdade

O sandbox serve para testar tudo sem mover um real. Para cobrar de verdade:

1. Rode a [conferência no sandbox](../README.md#conferir-o-asaas-no-sandbox) com a sua chave de teste.
2. Feche com o Asaas como o dinheiro fica guardado entre o pagamento e a entrega. Hoje ele fica na conta da plataforma. Se o contrato pedir subconta com split ou conta escrow, isso ainda precisa ser programado ([Pendente](../README.md#pendente)).
3. Se você testou neste servidor, apague os dados de teste, com as contas, os fretes e os documentos. Isto não tem volta:

   ```bash
   docker compose down
   docker volume rm fretai_banco fretai_documentos
   ```

   A API não sobe em produção com pagamento de teste no banco: o repasse automático mandaria Pix de verdade por um dinheiro que ninguém pagou.
4. No `.env`, troque os três juntos e suba de novo:

   ```bash
   ASAAS_URL=https://api.asaas.com/v3
   ASAAS_PRODUCAO_LIBERADA=true
   ASAAS_CHAVE='a chave de produção'
   ```

5. Refaça o webhook do passo 6 no painel de produção, que é outro.
6. Faça um frete pequeno de ponta a ponta antes de abrir para o público.

Sem `ASAAS_PRODUCAO_LIBERADA=true`, a API não sobe com o endereço de produção. A nota fiscal da taxa é emitida fora do Fretaí.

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

`./testar.sh` sobe tudo com valores de mentira, confere o site, o app, a API, a taxa, o cookie da sessão, o backup e a reinicialização, e apaga o que criou. O CI roda em todo PR. Não use no servidor de verdade: ele se recusa a rodar onde já existe um `.env`.

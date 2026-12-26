#!/usr/bin/env bash
# Cria o .env do servidor, com os segredos já gerados. Uso: ./preparar.sh seudominio.com.br
set -euo pipefail
cd "$(dirname "$0")"

dominio="${1:-}"
if ! [[ "$dominio" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]]; then
  echo "Uso: ./preparar.sh seudominio.com.br (sem https:// e sem www)" >&2
  exit 1
fi
if [ -e .env ]; then
  echo "O .env já existe e não foi alterado: as chaves dele abrem os dados do banco." >&2
  exit 1
fi

umask 077
preenchido="$(sed "s|^DOMINIO=$|DOMINIO=$dominio|" env.exemplo)"
for nome in FRETAI_DADOS_CHAVE FRETAI_ROSTO_CHAVE; do
  preenchido="$(sed "s|^$nome=$|$nome=$(openssl rand -base64 32)|" <<< "$preenchido")"
done
for nome in FRETAI_JWT_SEGREDO FRETAI_ARQUIVOS_SEGREDO FRETAI_ROSTO_TOKEN DB_PASSWORD ASAAS_WEBHOOK_TOKEN; do
  preenchido="$(sed "s|^$nome=$|$nome=$(openssl rand -hex 32)|" <<< "$preenchido")"
done
printf '%s\n' "$preenchido" > .env

echo "Criei o deploy/.env para $dominio."
echo "1. Copie a FRETAI_DADOS_CHAVE para um lugar seguro fora deste servidor."
echo "2. Preencha a parte \"Você preenche\"."
echo "3. Suba com: docker compose up -d --build --wait"

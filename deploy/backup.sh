#!/usr/bin/env bash
# Copia o banco e os documentos. Uso: ./backup.sh [pasta]   (guarda 14 dias; mude com DIAS=30)
# A FRETAI_DADOS_CHAVE não vai junto, de propósito: quem levar o backup não abre os CPFs.
set -euo pipefail
cd "$(dirname "$0")"

pasta="${1:-./backups}"
umask 077
mkdir -p "$pasta"
quando="$(date +%F-%H%M%S)"

# Primeiro com outro nome: um backup pela metade nunca parece inteiro.
docker compose exec -T postgres pg_dump -U fretai -Fc fretai > "$pasta/banco.parcial"
mv "$pasta/banco.parcial" "$pasta/banco-$quando.dump"
docker compose exec -T app tar -C /dados -czf - arquivos > "$pasta/documentos.parcial"
mv "$pasta/documentos.parcial" "$pasta/documentos-$quando.tar.gz"

find "$pasta" -maxdepth 1 \( -name 'banco-*.dump' -o -name 'documentos-*.tar.gz' \) -mtime +"${DIAS:-14}" -delete
echo "Backup em $pasta: banco-$quando.dump e documentos-$quando.tar.gz"

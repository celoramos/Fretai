#!/usr/bin/env bash
# Sobe o pacote inteiro com valores de mentira, em fretai.localhost, e confere o que um lançamento precisa.
# Roda no CI. Precisa de Docker e das portas 80 e 443 livres; apaga tudo o que criou no fim.
set -euo pipefail
cd "$(dirname "$0")"
[ ! -e .env ] || { echo "Já existe um deploy/.env: este teste não roda num servidor de verdade." >&2; exit 1; }

# Outro nome de projeto: nem por engano toca nos volumes do Fretaí de verdade.
export COMPOSE_PROJECT_NAME=fretai-teste
D=fretai.localhost
tmp="$(mktemp -d)"
limpa() {
  codigo=$?
  [ $codigo -eq 0 ] || docker compose logs --tail 80 || true
  docker compose down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf .env "$tmp"
  exit $codigo
}
trap limpa EXIT

ok() { echo "ok: $1"; }
falha() { echo "FALHOU: $1" >&2; exit 1; }
# pede <host> <caminho> [opções do curl]: resposta em $tmp/corpo e $tmp/cabecalhos, código na saída
pede() {
  local host="$1" caminho="$2"; shift 2
  curl -sk --max-time 30 --resolve "$host:443:127.0.0.1" -D "$tmp/cabecalhos" -o "$tmp/corpo" -w '%{http_code}' "$@" "https://$host$caminho"
}
espera() { [ "$2" = "$3" ] && ok "$1" || { head -c 600 "$tmp/corpo" >&2 || true; falha "$1 (esperava $2, veio $3)"; }; }
cabecalho() { grep -qi "^$1:.*$2" "$tmp/cabecalhos" && ok "cabeçalho $1 $2" || { cat "$tmp/cabecalhos" >&2; falha "cabeçalho $1 $2"; }; }
json() { printf '%s' "$1" | curl_json "$2" "$3"; }
curl_json() { pede "$1" "$2" -X POST -H 'Content-Type: application/json' --data-binary @-; }

./preparar.sh "$D" >/dev/null
! ./preparar.sh "$D" 2>/dev/null || falha "preparar.sh reescreveu o .env"
ok "preparar.sh não reescreve um .env que já existe"
sed -i -e 's|^FRETAI_ADMIN_EMAIL=.*|FRETAI_ADMIN_EMAIL=admin@teste.local|' \
  -e "s|^FRETAI_ADMIN_SENHA=.*|FRETAI_ADMIN_SENHA='Estrada-Longa-2026'|" -e 's|^FRETAI_ADMIN_CPF=.*|FRETAI_ADMIN_CPF=52998224725|' \
  -e 's|^FRETAI_TAXA_EMPRESA=.*|FRETAI_TAXA_EMPRESA=2.5|' -e 's|^FRETAI_TAXA_PESSOA_FISICA=.*|FRETAI_TAXA_PESSOA_FISICA=15|' \
  -e "s|^ASAAS_CHAVE=.*|ASAAS_CHAVE='\$aact_de_mentira'|" -e 's|^SMTP_HOST=.*|SMTP_HOST=smtp.invalid|' \
  -e "s|^SMTP_USUARIO=.*|SMTP_USUARIO='ninguem'|" -e "s|^SMTP_SENHA=.*|SMTP_SENHA='nada'|" \
  -e 's|^FRETAI_EMAIL_REMETENTE=.*|FRETAI_EMAIL_REMETENTE=nao-responda@teste.local|' .env

docker compose up -d --build --wait --wait-timeout 300
[ "$(docker compose exec -T app printenv ASAAS_CHAVE)" = '$aact_de_mentira' ] || falha "a chave do Asaas chegou cortada"
ok "a chave do Asaas chega inteira"
abertas="$(docker ps --filter label=com.docker.compose.project=$COMPOSE_PROJECT_NAME --format '{{.Label "com.docker.compose.service"}} {{.Ports}}' | grep -- '->' | cut -d' ' -f1 | sort -u)"
espera "só o web abre porta para fora" web "$abertas"

# O serviço de rosto carrega os modelos na subida.
for _ in $(seq 30); do docker compose exec -T app wget -qO- http://rosto:8090/saude >/dev/null 2>&1 && break; sleep 2; done
docker compose exec -T app wget -qO- http://rosto:8090/saude >/dev/null || falha "a API não alcança a conferência de rosto"
ok "a API alcança a conferência de rosto"

# O Caddy cria o certificado local nos primeiros segundos.
for _ in $(seq 20); do [ "$(pede "$D" / || true)" = 200 ] && break; sleep 1; done
espera "site no ar" 200 "$(pede "$D" /)"
grep -q "const APP = 'https://app.$D'" "$tmp/corpo" && grep -q "<meta property=\"og:image\" content=\"https://$D/compartilhar.png\">" "$tmp/corpo" || falha "endereços no site"
ok "o site leva ao app e tem a imagem de compartilhamento"
grep -q '2,5% em frete de empresa e 15% em frete de pessoa física' "$tmp/corpo" || falha "a taxa nos Termos do site"
! grep -q 'Em pré-lançamento\.' "$tmp/corpo" || falha "o site no ar ainda diz que está em pré-lançamento"
docker compose exec -T web grep -rqE 'VITE_TAXA_EMPRESA:.2\.5.' /srv/app/assets || falha "a taxa nos Termos do app"
ok "os Termos do site e do app dizem a taxa do .env"
espera "imagem de compartilhamento" 200 "$(pede "$D" /compartilhar.png)"
espera "http vira https" 308 "$(curl -s -o /dev/null -w '%{http_code}' -H "Host: $D" http://127.0.0.1/)"
espera "www vai para o site" 301 "$(pede "www.$D" /)"

espera "app no ar" 200 "$(pede "app.$D" /)"
cabecalho Content-Security-Policy "frame-ancestors 'none'"
cabecalho Strict-Transport-Security max-age
script="$(grep -oE '/assets/[^"]+\.js' "$tmp/corpo" | head -1)"
espera "endereço interno do app abre direto" 200 "$(pede "app.$D" /entrar)"
espera "código do app" 200 "$(pede "app.$D" "$script")"
cabecalho Cache-Control immutable
espera "arquivo de versão antiga é 404" 404 "$(pede "app.$D" /assets/nao-existe.js)"

espera "API responde pelo domínio do app" 401 "$(pede "app.$D" /api/auth/eu)"
espera "cria conta" 201 "$(json '{"cpf":"11144477735","nome":"Teste da Subida","email":"subida@teste.local","senha":"Estrada-Longa-2026","telefone":"(71) 98877-1234"}' "app.$D" /api/clientes)"
espera "entra" 200 "$(json '{"email":"subida@teste.local","senha":"Estrada-Longa-2026"}' "app.$D" /api/auth/login)"
grep -i '^set-cookie:' "$tmp/cabecalhos" | grep -i 'secure' | grep -i 'httponly' | grep -qi 'samesite=strict' || falha "cookie da sessão sem Secure, HttpOnly ou SameSite"
ok "cookie da sessão protegido"
acesso="$(grep -oE '"accessToken":"[^"]+' "$tmp/corpo" | cut -d'"' -f4)"
espera "a API responde a taxa" 200 "$(pede "app.$D" /api/taxa -H "Authorization: Bearer $acesso")"
grep -qE '"percentual":15(\.0+)?[,}]' "$tmp/corpo" || { cat "$tmp/corpo" >&2; falha "a taxa do .env na API"; }
ok "a API cobra a taxa do .env"
espera "administrador entra" 200 "$(json '{"email":"admin@teste.local","senha":"Estrada-Longa-2026"}' "app.$D" /api/auth/login)"

docker compose exec -T app sh -c 'echo documento > /dados/arquivos/teste.txt' || falha "a API não grava documentos"
./backup.sh "$tmp/backups"
docker compose exec -T postgres createdb -U fretai restaurado
docker compose exec -T postgres pg_restore -U fretai -d restaurado --exit-on-error < "$(ls "$tmp"/backups/banco-*.dump)"
conta() { docker compose exec -T postgres psql -U fretai -d "$1" -Atc 'select count(*) from usuario'; }
espera "o backup restaura todas as contas" "$(conta fretai)" "$(conta restaurado)"
tar -tzf "$(ls "$tmp"/backups/documentos-*.tar.gz)" | grep -q teste.txt || falha "documentos no backup"
ok "o backup leva os documentos"

docker compose restart app >/dev/null
docker compose up -d --wait --wait-timeout 180 >/dev/null 2>&1
espera "a conta continua valendo depois de reiniciar" 200 "$(json '{"email":"subida@teste.local","senha":"Estrada-Longa-2026"}' "app.$D" /api/auth/login)"
echo "Tudo certo."

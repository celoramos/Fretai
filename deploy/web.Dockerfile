# Monta o app e o site e serve os dois com o Caddy. O contexto é a raiz do repositório.
FROM node:24-slim AS build
WORKDIR /fretai/frontend
# Dependências primeiro: a camada fica em cache enquanto o package-lock.json não muda.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
# Vazios = sem entrar com Google e sem verificação contra robôs. Os dois são públicos: vão no JavaScript da página.
ARG VITE_GOOGLE_CLIENT_ID=
ARG VITE_TURNSTILE_SITE_KEY=
# As taxas, para os Termos do app e do site. Vazias = ainda não decididas: a página mostra o que falta.
ARG VITE_TAXA_EMPRESA=
ARG VITE_TAXA_PESSOA_FISICA=
COPY site/ /fretai/site/
COPY deploy/endereco-do-site.mjs deploy/textos-do-site.mjs /fretai/deploy/
ARG DOMINIO
# Antes do build do app: taxa ou dado da empresa errado para aqui, com a mensagem do que corrigir.
RUN node /fretai/deploy/textos-do-site.mjs /fretai/site/index.html \
  && node /fretai/deploy/endereco-do-site.mjs /fretai/site/index.html "$DOMINIO"
RUN npm run build

FROM caddy:2.11.9-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /fretai/frontend/dist /srv/app
COPY --from=build /fretai/site /srv/site

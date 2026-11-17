# Serviço de rosto

Mede o que a API do Fretaí precisa para conferir o rosto do motorista: se há um rosto, se ele é de verdade
(prova de vida) e quanto se parece com a referência. **Não guarda nada.** Quem decide é a API, com os
limiares de `fretai.rosto.*` no `application.yml`.

Roda com o [uniface](https://github.com/yakhyo/uniface), só com modelos de licença que permite uso comercial:
RetinaFace (detecção), EdgeFace (comparação) e MiniFASNet V2 (prova de vida). ArcFace e SCRFD ficam de fora,
porque os pesos são de uso não comercial.

> **Antes de produção:** o EdgeFace foi treinado no WebFace260M e o RetinaFace no WIDER FACE, conjuntos com
> termos de pesquisa. Falta uma checagem jurídica sobre o uso comercial dos pesos.

## Rodar

Pelo compose, junto com a API: `docker compose up --build` (o serviço `rosto` sobe na 8090, só em localhost).

Sozinho, com Python 3.11 a 3.14:

```bash
cd servicos/rosto
python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt   # no Windows: .venv\Scripts\pip
FRETAI_ROSTO_TOKEN=rosto-dev .venv/bin/uvicorn app:app_de_producao --factory --port 8090
```

Na primeira subida fora do Docker, o uniface baixa os pesos para `~/.uniface/models/` (ou `UNIFACE_CACHE_DIR`).

## Testes

```bash
python -m pytest servicos/rosto/testes -q
```

Os testes usam um motor falso: conferem o contrato HTTP e a conta (média dos quadros, cosseno, menor
confiança de vida), não os modelos. A calibração com fotos reais de CNH é manual e está nas pendências do
README principal.

## API

`GET /saude` → `{"ok": true}`

`POST /v1/conferir`, multipart, cabeçalho `X-Rosto-Token`:

| Campo | O que é |
|---|---|
| `quadros` | 1 a 5 imagens JPEG ou PNG da selfie |
| `referencia_imagem` | foto da CNH (cadastro) |
| `referencia_embedding` | base64 de float32 little-endian, o rosto do cadastro (saída) |

Vai exatamente uma das duas referências. Resposta:

```json
{"rostoEncontrado": true, "vivo": true, "confiancaVida": 0.97, "similaridade": 0.62, "embedding": "…"}
```

`embedding` é a média normalizada dos quadros, que a API guarda cifrada como rosto do cadastro.
`similaridade` vem `null` quando falta rosto num quadro ou na CNH. 401 sem token válido; 422 para pedido
mal formado.

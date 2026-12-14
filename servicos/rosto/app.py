"""
Serviço de rosto do Fretaí. Não guarda nada: recebe os quadros da selfie e uma referência (a foto da CNH ou
o embedding do cadastro) e devolve as medidas. Quem decide se aprova é a API do Fretaí, com os limiares dela.

POST /v1/conferir (multipart, cabeçalho X-Rosto-Token)
  quadros               1 a 5 imagens JPEG ou PNG da selfie
  referencia_imagem     foto da CNH                         } exatamente um dos dois
  referencia_embedding  base64 de float32 little-endian     }
→ {rostoEncontrado, vivo, confiancaVida, similaridade, embedding}
"""
import base64
import binascii
import hmac
import os
from typing import Annotated

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile

MAXIMO_QUADROS = 5


def criar_app(motor, token: str) -> FastAPI:
    app = FastAPI(title="Fretaí · rosto", docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/saude")
    def saude():
        return {"ok": True}

    @app.post("/v1/conferir")
    async def conferir(
        quadros: Annotated[list[UploadFile] | None, File()] = None,
        referencia_imagem: Annotated[UploadFile | None, File()] = None,
        referencia_embedding: Annotated[str | None, Form()] = None,
        x_rosto_token: Annotated[str | None, Header()] = None,
    ):
        # O token vem antes de qualquer validação: sem ele, ninguém descobre nem o formato do pedido.
        if not x_rosto_token or not hmac.compare_digest(x_rosto_token.encode(), token.encode()):
            raise HTTPException(status_code=401, detail="Token inválido.")
        quadros = quadros or []
        if not 1 <= len(quadros) <= MAXIMO_QUADROS:
            raise HTTPException(status_code=422, detail=f"Envie de 1 a {MAXIMO_QUADROS} quadros.")
        if (referencia_imagem is None) == (referencia_embedding is None):
            raise HTTPException(status_code=422,
                                detail="Envie a referência como imagem ou como embedding, um dos dois.")

        imagens = [_imagem(await q.read()) for q in quadros]
        vivos, confiancas, embeddings = [], [], []
        for imagem in imagens:
            rosto = _maior(motor.rostos(imagem))
            if rosto is None:
                return _resposta(False, False, 0.0, None, None)
            vivo, confianca = motor.vivo(imagem, rosto)
            vivos.append(vivo)
            confiancas.append(confianca)
            embeddings.append(_normalizar(motor.embedding(imagem, rosto)))
        selfie = _normalizar(np.mean(embeddings, axis=0))
        vivo, confianca_vida = all(vivos), float(min(confiancas))

        if referencia_imagem is not None:
            imagem = _imagem(await referencia_imagem.read())
            rosto = _maior(motor.rostos(imagem))
            if rosto is None:
                # Sem rosto na CNH ainda vale guardar o da selfie: o admin pode aprovar na revisão.
                return _resposta(False, vivo, confianca_vida, None, selfie)
            referencia = _normalizar(motor.embedding(imagem, rosto))
        else:
            referencia = _normalizar(_embedding(referencia_embedding))
            if referencia.shape != selfie.shape:
                raise HTTPException(status_code=422, detail="Embedding de referência com tamanho errado.")

        return _resposta(True, vivo, confianca_vida, float(np.dot(selfie, referencia)), selfie)

    return app


def app_de_producao() -> FastAPI:
    """Fábrica do uvicorn: `uvicorn app:app_de_producao --factory`."""
    from motor import Motor

    token = os.environ.get("FRETAI_ROSTO_TOKEN", "")
    if not token:
        raise RuntimeError("Defina FRETAI_ROSTO_TOKEN: sem ele, qualquer um na rede usaria o serviço.")
    return criar_app(Motor(), token)


def _imagem(dados: bytes) -> np.ndarray:
    imagem = cv2.imdecode(np.frombuffer(dados, dtype=np.uint8), cv2.IMREAD_COLOR) if dados else None
    if imagem is None:
        raise HTTPException(status_code=422, detail="Imagem inválida: envie JPEG ou PNG.")
    return imagem


def _embedding(texto: str) -> np.ndarray:
    try:
        vetor = np.frombuffer(base64.b64decode(texto, validate=True), dtype="<f4")
    except (binascii.Error, ValueError):
        raise HTTPException(status_code=422, detail="Embedding de referência inválido.")
    if vetor.size == 0:
        raise HTTPException(status_code=422, detail="Embedding de referência vazio.")
    return vetor


def _maior(rostos):
    """Com mais de um rosto no quadro, vale o maior: é quem está segurando o celular."""
    return max(rostos, key=lambda r: r.area) if rostos else None


def _normalizar(vetor) -> np.ndarray:
    vetor = np.asarray(vetor, dtype=np.float32).reshape(-1)
    norma = float(np.linalg.norm(vetor))
    return vetor / norma if norma > 0 else vetor


def _resposta(rosto_encontrado, vivo, confianca_vida, similaridade, embedding):
    return {
        "rostoEncontrado": bool(rosto_encontrado),
        "vivo": bool(vivo),
        "confiancaVida": float(confianca_vida),
        "similaridade": similaridade,
        "embedding": None if embedding is None
        else base64.b64encode(np.asarray(embedding, dtype="<f4").tobytes()).decode(),
    }

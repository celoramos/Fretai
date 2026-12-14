"""
Testes da API do serviço de rosto, com um motor falso: o que se testa aqui é o contrato HTTP e a conta
(média dos quadros, cosseno, menor confiança), não os modelos do uniface.

As imagens são quadrados de uma cor só. O motor falso lê a cor como um código:
  0   = quadro sem rosto
  50  = rosto falso (foto de foto)
  100, 101, 102... = pessoas diferentes (embedding com 1 na posição cor % 4)
"""
import base64

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import criar_app
from motor import Rosto

TOKEN = "segredo-de-teste"
SEM_ROSTO = 0
FALSO = 50


def png(cor: int) -> bytes:
    imagem = np.full((8, 8, 3), cor, dtype=np.uint8)
    ok, dados = cv2.imencode(".png", imagem)
    assert ok
    return dados.tobytes()


def b64(vetor) -> str:
    return base64.b64encode(np.asarray(vetor, dtype="<f4").tobytes()).decode()


def decodificar(texto: str) -> np.ndarray:
    return np.frombuffer(base64.b64decode(texto), dtype="<f4")


class MotorFalso:
    def rostos(self, imagem):
        if int(imagem.mean()) == SEM_ROSTO:
            return []
        return [Rosto(bbox=np.array([0, 0, 8, 8], dtype=float), landmarks=np.zeros((5, 2)), confianca=0.99)]

    def vivo(self, imagem, rosto):
        cor = int(imagem.mean())
        if cor == FALSO:
            return False, 0.2
        return True, 0.9 + cor / 10000

    def embedding(self, imagem, rosto):
        vetor = np.zeros(4, dtype=np.float32)
        vetor[int(imagem.mean()) % 4] = 1.0
        return vetor


@pytest.fixture
def cliente():
    return TestClient(criar_app(MotorFalso(), TOKEN))


def conferir(cliente, quadros, imagem=None, embedding=None, token=TOKEN):
    arquivos = [("quadros", (f"q{i}.png", png(cor), "image/png")) for i, cor in enumerate(quadros)]
    if imagem is not None:
        arquivos.append(("referencia_imagem", ("cnh.png", png(imagem), "image/png")))
    dados = {"referencia_embedding": embedding} if embedding is not None else {}
    cabecalhos = {"X-Rosto-Token": token} if token is not None else {}
    return cliente.post("/v1/conferir", files=arquivos or None, data=dados, headers=cabecalhos)


def test_saude(cliente):
    assert cliente.get("/saude").json() == {"ok": True}


def test_sem_token_responde_401(cliente):
    assert conferir(cliente, [100], imagem=100, token=None).status_code == 401
    assert conferir(cliente, [100], imagem=100, token="errado").status_code == 401


def test_sem_quadros_responde_422(cliente):
    assert conferir(cliente, [], imagem=100).status_code == 422


def test_com_as_duas_referencias_responde_422(cliente):
    assert conferir(cliente, [100], imagem=100, embedding=b64([1, 0, 0, 0])).status_code == 422


def test_sem_referencia_responde_422(cliente):
    assert conferir(cliente, [100]).status_code == 422


def test_mais_de_cinco_quadros_responde_422(cliente):
    assert conferir(cliente, [100] * 6, imagem=100).status_code == 422


def test_quadro_que_nao_e_imagem_responde_422(cliente):
    arquivos = [("quadros", ("q.png", b"nao sou imagem", "image/png")),
                ("referencia_imagem", ("cnh.png", png(100), "image/png"))]
    resposta = cliente.post("/v1/conferir", files=arquivos, headers={"X-Rosto-Token": TOKEN})
    assert resposta.status_code == 422


def test_mesma_pessoa_da_similaridade_1(cliente):
    corpo = conferir(cliente, [100, 100, 100], imagem=100).json()
    assert corpo["rostoEncontrado"] is True
    assert corpo["vivo"] is True
    assert corpo["similaridade"] == pytest.approx(1.0)
    assert decodificar(corpo["embedding"]) == pytest.approx([1, 0, 0, 0])


def test_embedding_e_a_media_normalizada_dos_quadros(cliente):
    corpo = conferir(cliente, [100, 101], imagem=100).json()
    meio = 1 / np.sqrt(2)
    assert decodificar(corpo["embedding"]) == pytest.approx([meio, meio, 0, 0], abs=1e-6)
    assert corpo["similaridade"] == pytest.approx(meio, abs=1e-6)


def test_pessoas_diferentes_dao_similaridade_0(cliente):
    assert conferir(cliente, [101], imagem=100).json()["similaridade"] == pytest.approx(0.0)


def test_quadro_sem_rosto_da_rosto_encontrado_falso(cliente):
    corpo = conferir(cliente, [100, SEM_ROSTO], imagem=100).json()
    assert corpo["rostoEncontrado"] is False
    assert corpo["similaridade"] is None
    assert corpo["embedding"] is None


def test_cnh_sem_rosto_ainda_devolve_o_embedding_da_selfie(cliente):
    corpo = conferir(cliente, [100], imagem=SEM_ROSTO).json()
    assert corpo["rostoEncontrado"] is False
    assert corpo["similaridade"] is None
    assert decodificar(corpo["embedding"]) == pytest.approx([1, 0, 0, 0])


def test_um_quadro_falso_derruba_vivo(cliente):
    corpo = conferir(cliente, [100, FALSO, 100], imagem=100).json()
    assert corpo["vivo"] is False
    assert corpo["confiancaVida"] == pytest.approx(0.2)


def test_referencia_por_embedding_base64(cliente):
    corpo = conferir(cliente, [101], embedding=b64([0, 1, 0, 0])).json()
    assert corpo["similaridade"] == pytest.approx(1.0)


def test_embedding_de_tamanho_errado_responde_422(cliente):
    assert conferir(cliente, [101], embedding=b64([0, 1, 0])).status_code == 422

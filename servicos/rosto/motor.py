"""
O que os modelos do uniface fazem por nós, atrás de três métodos. O resto do serviço não importa o uniface:
assim os testes da API rodam com um motor falso, sem baixar modelo nenhum.

Só modelos que podem ser usados comercialmente (veja a página de licenças do uniface):
  - RetinaFace MNET_V2 para achar o rosto. O BlazeFace não serve: devolve 6 pontos sem os cantos da boca,
    e a comparação precisa dos 5 pontos para alinhar o rosto.
  - EdgeFace (BSD-3) para comparar. Pendente: foi treinado no WebFace260M; checagem jurídica antes de produção.
  - MiniFASNet V2 (Apache-2.0) para a prova de vida.
ArcFace e SCRFD ficam de fora: os pesos são de uso não comercial.
"""
from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class Rosto:
    bbox: np.ndarray  # [x1, y1, x2, y2]
    landmarks: np.ndarray  # (5, 2)
    confianca: float

    @property
    def area(self) -> float:
        x1, y1, x2, y2 = (float(v) for v in self.bbox[:4])
        return max(0.0, x2 - x1) * max(0.0, y2 - y1)


class Motor:
    def __init__(self) -> None:
        # Importados aqui: quem só testa a API não precisa do uniface instalado.
        from uniface.constants import RetinaFaceWeights
        from uniface.detection import RetinaFace
        from uniface.recognition import EdgeFace
        from uniface.spoofing import MiniFASNet

        self._detector = RetinaFace(model_name=RetinaFaceWeights.MNET_V2)
        self._comparador = EdgeFace()
        self._vida = MiniFASNet()

    def rostos(self, imagem: np.ndarray) -> list[Rosto]:
        return [Rosto(bbox=np.asarray(f.bbox, dtype=float), landmarks=np.asarray(f.landmarks, dtype=float),
                      confianca=float(f.confidence))
                for f in self._detector.detect(imagem)]

    def vivo(self, imagem: np.ndarray, rosto: Rosto) -> tuple[bool, float]:
        """A chance de ser um rosto de verdade. O MiniFASNet dá a confiança da classe que venceu."""
        resultado = self._vida.predict(imagem, rosto.bbox)
        real = bool(resultado.is_real)
        confianca = float(resultado.confidence)
        return real, confianca if real else 1.0 - confianca

    def embedding(self, imagem: np.ndarray, rosto: Rosto) -> np.ndarray:
        vetor = self._comparador.get_normalized_embedding(imagem, rosto.landmarks)
        return np.asarray(vetor, dtype=np.float32).reshape(-1)

/*
 * Câmera da selfie, dentro da página. Não usa <input type="file">: o celular ofereceria a galeria, e a
 * conferência precisa de um rosto na frente da câmera agora, não de uma foto guardada.
 *
 * Três quadros seguidos, a 300 ms um do outro: a prova de vida compara os três. Cada quadro sai em JPEG com
 * no máximo 720 px no lado maior, o bastante para o rosto e leve para subir com sinal fraco no pátio.
 */
const LADO_MAXIMO = 720
const QUALIDADE = 0.85

/** Platform fact: fora de https (ou localhost) o navegador nem expõe mediaDevices. */
export async function abrirCameraFrontal(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('sem mediaDevices', 'NotSupportedError')
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 1280 } },
    audio: false,
  })
  video.srcObject = stream
  await video.play()
  return stream
}

export function pararCamera(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop())
}

export async function capturarQuadros(video: HTMLVideoElement, quantidade = 3, intervaloMs = 300): Promise<Blob[]> {
  const quadros: Blob[] = []
  for (let i = 0; i < quantidade; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, intervaloMs))
    quadros.push(await quadro(video))
  }
  return quadros
}

function quadro(video: HTMLVideoElement): Promise<Blob> {
  const escala = Math.min(1, LADO_MAXIMO / Math.max(video.videoWidth, video.videoHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(video.videoWidth * escala)
  canvas.height = Math.round(video.videoHeight * escala)
  // O vídeo aparece espelhado na tela (como um espelho), mas o quadro vai como a câmera viu.
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
  return new Promise((resolver, rejeitar) =>
    canvas.toBlob((b) => (b ? resolver(b) : rejeitar(new Error('sem quadro'))), 'image/jpeg', QUALIDADE),
  )
}

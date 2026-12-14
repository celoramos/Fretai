import { useEffect, useRef, useState } from 'react'
import { abrirCameraFrontal, capturarQuadros, pararCamera } from '../camera'
import { mensagemErroCamera } from '../rosto'

type Fase = 'abrindo' | 'pronta' | 'tirando' | 'erro'

/*
 * A selfie da conferência do rosto, tirada aqui mesmo, sem galeria. O vídeo aparece espelhado, como num
 * espelho, e a moldura oval só mostra onde pôr o rosto. A câmera desliga quando o componente sai da tela.
 */
export function CameraSelfie({ onPronto, onCancelar, enviando, rotuloAcao = 'Tirar selfie' }: {
  onPronto: (quadros: Blob[]) => void
  onCancelar: () => void
  enviando: boolean
  rotuloAcao?: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [fase, setFase] = useState<Fase>('abrindo')
  const [erro, setErro] = useState('')
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    const v = video.current
    if (!v) return
    let ativo = true
    setFase('abrindo')
    abrirCameraFrontal(v)
      .then((s) => {
        if (!ativo) return pararCamera(s)
        stream.current = s
        setFase('pronta')
      })
      .catch((falha: unknown) => {
        if (!ativo) return
        setErro(mensagemErroCamera(falha instanceof DOMException ? falha.name : ''))
        setFase('erro')
      })
    return () => {
      ativo = false
      pararCamera(stream.current)
      stream.current = null
    }
  }, [tentativa])

  async function tirar() {
    if (!video.current) return
    setFase('tirando')
    try {
      const quadros = await capturarQuadros(video.current)
      setFase('pronta')
      onPronto(quadros)
    } catch {
      setErro('Não deu para tirar a selfie. Tente de novo.')
      setFase('erro')
    }
  }

  const aviso = fase === 'erro' ? erro : fase === 'abrindo' ? 'Abrindo a câmera…' : 'Rosto dentro da moldura, de frente e com luz.'
  return (
    <div className="selfie">
      <div className="selfie__quadro">
        <video ref={video} className="selfie__video" muted playsInline aria-label="Câmera da frente" />
        <span className="selfie__guia" aria-hidden="true" />
      </div>
      <p aria-live="polite" className={fase === 'erro' ? 'frete-m__estado frete-m__estado--alerta' : 'folha__texto'}>{aviso}</p>
      <div className="folha__acoes">
        {fase === 'erro' ? (
          <button type="button" className="botao botao--primario botao--largo" onClick={() => setTentativa((t) => t + 1)}>Tentar de novo</button>
        ) : (
          <button type="button" className="botao botao--primario botao--largo" disabled={fase !== 'pronta' || enviando} onClick={tirar}>
            {enviando ? 'Conferindo…' : fase === 'tirando' ? 'Tirando…' : rotuloAcao}
          </button>
        )}
        <button type="button" className="botao botao--secundario botao--largo" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  )
}

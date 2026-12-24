import { useEffect, useRef } from 'react'

/**
 * Quem recebeu a carga assina com o dedo, na tela do motorista. A cada traço, aoMudar recebe o desenho inteiro em
 * PNG (null depois de limpar). inicial: a assinatura do rascunho, desenhada de volta no papel.
 * Papel, tinta e espessura do traço vêm de tokens.css (--cor-papel, --cor-tinta, --traco-assinatura).
 * Accepted cost: assinatura não tem caminho por teclado; quem não usa o toque precisa de ajuda de
 * outra pessoa para assinar.
 */
export function Assinatura({ inicial, aoMudar, rotulo }: { inicial: Blob | null; aoMudar: (png: Blob | null) => void; rotulo: string }) {
  const tela = useRef<HTMLCanvasElement>(null)
  const desenhando = useRef(false)
  const temTraco = useRef(inicial != null)

  // Pinta o papel e prepara a caneta. Platform fact: o canvas mede em pixels do aparelho, então o
  // tamanho em CSS é multiplicado pela densidade da tela para o traço não sair borrado.
  function preparar(forcar = false) {
    const canvas = tela.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || (temTraco.current && !forcar)) return
    const escala = window.devicePixelRatio || 1
    canvas.width = Math.round(canvas.clientWidth * escala)
    canvas.height = Math.round(canvas.clientHeight * escala)
    const estilo = getComputedStyle(canvas)
    ctx.setTransform(escala, 0, 0, escala, 0, 0)
    ctx.fillStyle = estilo.getPropertyValue('--cor-papel').trim()
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight)
    ctx.strokeStyle = estilo.getPropertyValue('--cor-tinta').trim()
    ctx.lineWidth = parseFloat(estilo.getPropertyValue('--traco-assinatura'))
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
  }

  // O celular pode estar em outra posição: a assinatura entra inteira, sem esticar.
  async function repor(png: Blob) {
    const imagem = await createImageBitmap(png)
    const canvas = tela.current
    if (canvas && temTraco.current) {
      const escala = Math.min(canvas.clientWidth / imagem.width, canvas.clientHeight / imagem.height)
      canvas.getContext('2d')?.drawImage(imagem, 0, 0, imagem.width * escala, imagem.height * escala)
    }
    imagem.close()
  }

  useEffect(() => {
    preparar(true)
    // PNG que o navegador não abre: volta a pedir a assinatura, em vez de enviar um papel em branco.
    if (inicial) repor(inicial).catch(() => { temTraco.current = false; aoMudar(null) })
    // Girar o celular redimensiona o papel só enquanto ele está em branco: não apaga uma assinatura feita.
    const aoRedimensionar = () => preparar()
    window.addEventListener('resize', aoRedimensionar)
    return () => window.removeEventListener('resize', aoRedimensionar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const ponto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  return (
    <div className="assinatura">
      <canvas
        ref={tela}
        className="assinatura__papel"
        role="img"
        aria-label={rotulo}
        onPointerDown={(e) => {
          const ctx = e.currentTarget.getContext('2d')
          if (!ctx) return
          // O traço continua mesmo se o dedo sair do quadro. Platform fact: alguns navegadores recusam a captura
          // de um ponteiro que já terminou; sem ela o traço só para na borda.
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            /* segue sem captura */
          }
          desenhando.current = true
          const { x, y } = ponto(e)
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x, y + 0.01)
          ctx.stroke()
        }}
        onPointerMove={(e) => {
          if (!desenhando.current) return
          const ctx = e.currentTarget.getContext('2d')
          if (!ctx) return
          const { x, y } = ponto(e)
          ctx.lineTo(x, y)
          ctx.stroke()
        }}
        onPointerUp={() => {
          if (!desenhando.current) return
          desenhando.current = false
          temTraco.current = true
          tela.current?.toBlob((png) => temTraco.current && aoMudar(png), 'image/png')
        }}
        onPointerCancel={() => {
          desenhando.current = false
        }}
      />
      <button
        type="button"
        className="botao botao--fantasma assinatura__limpar"
        onClick={() => {
          temTraco.current = false
          preparar(true)
          aoMudar(null)
        }}
      >
        Limpar
      </button>
    </div>
  )
}

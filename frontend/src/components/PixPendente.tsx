import { useState } from 'react'
import { dataHora } from '../formato'

/** O QR Code e o copia e cola de um Pix ainda não pago: o do frete ou o da estadia. */
export function PixPendente({ pix, nome = 'Pix' }: { pix: { pixQrCodeBase64: string | null; pixCopiaECola: string | null; vencimento: string | null }; nome?: string }) {
  const [copiado, setCopiado] = useState(false)
  const codigo = pix.pixCopiaECola

  async function copiar(texto: string) {
    await navigator.clipboard.writeText(texto)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  return (
    <div className="pix">
      {pix.pixQrCodeBase64 && <img className="pix__qr" src={`data:image/png;base64,${pix.pixQrCodeBase64}`} width={220} height={220} alt={`QR Code do ${nome}`} />}
      <div className="pix__texto">
        <p className="bloco__titulo">Pix copia e cola</p>
        {codigo && <code className="pix__codigo">{codigo}</code>}
        <div className="pix__acoes" aria-live="polite">
          {codigo && <button type="button" className="botao botao--secundario" onClick={() => copiar(codigo)}>{copiado ? 'Copiado' : 'Copiar código'}</button>}
          {pix.vencimento && <span className="detalhe">Vence {dataHora(pix.vencimento)}</span>}
        </div>
      </div>
    </div>
  )
}

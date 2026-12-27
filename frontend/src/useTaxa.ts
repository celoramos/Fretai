import { useEffect, useState } from 'react'
import { api } from './api/cliente'

/** A taxa de quem está logado, em %, antes de o frete existir (depois vale a dele, taxaPercentual). Se a consulta
 *  falhar, a linha só não aparece aqui: a tela do Pix mostra de novo. */
export function useTaxa() {
  const [percentual, setPercentual] = useState<number | null>(null)
  useEffect(() => {
    let vivo = true
    api<{ percentual: number }>('GET', '/api/taxa')
      .then((t) => vivo && setPercentual(t.percentual))
      .catch(() => undefined)
    return () => {
      vivo = false
    }
  }, [])
  return percentual
}

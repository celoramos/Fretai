import { useEffect, useState } from 'react'
import { api, comoProblema } from '../../../api/cliente'
import type { Problema } from '../../../api/tipos'
import { consultaDaPrevia, type Previa } from '../../../previa'
import type { Rascunho } from './rascunho'

export type EstadoDaPrevia =
  | { fase: 'vazia' }
  /** rota: a de antes, quando só mudou a carga ou o caminhão. */
  | { fase: 'calculando'; rota: Previa | null }
  | { fase: 'erro'; problema: Problema }
  | { fase: 'pronta'; previa: Previa }

type Resposta = { consulta: string; ceps: string } & ({ previa: Previa } | { problema: Problema })

/** Pergunta à API meio segundo depois da última mudança: marcar três caminhões seguidos é uma pergunta só. */
export function usePrevia(empresaId: string | null | undefined, r: Rascunho): EstadoDaPrevia {
  const { consulta, ceps } = consultaDaPrevia(r) ?? { consulta: null, ceps: null }
  const [resposta, setResposta] = useState<Resposta | null>(null)

  useEffect(() => {
    if (!consulta || !empresaId) return
    let vivo = true
    const espera = setTimeout(() => {
      api<Previa>('GET', `/api/fretes/empresa/${empresaId}/previa?${consulta}`)
        .then((previa) => vivo && setResposta({ consulta, ceps, previa }))
        .catch((e: unknown) => vivo && setResposta({ consulta, ceps, problema: comoProblema(e) }))
    }, 500)
    return () => {
      vivo = false
      clearTimeout(espera)
    }
  }, [consulta, ceps, empresaId])

  if (!consulta) return { fase: 'vazia' }
  if (resposta?.consulta !== consulta) {
    return { fase: 'calculando', rota: resposta?.ceps === ceps && 'previa' in resposta ? resposta.previa : null }
  }
  return 'previa' in resposta ? { fase: 'pronta', previa: resposta.previa } : { fase: 'erro', problema: resposta.problema }
}

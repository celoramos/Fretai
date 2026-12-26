import { useState } from 'react'
import { api } from '../../api/cliente'
import type { Empresa } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'

/** A empresa quando ela ainda não pode publicar; nulo nos outros casos, inclusive sem resposta: aí a API decide. */
export function useCadastroPendente(empresaId: string | null | undefined): [Empresa | null, (nova: Empresa) => void] {
  const [estado] = useRecurso(() => api<Empresa>('GET', `/api/empresas/${empresaId}`), [empresaId])
  const [mudou, setMudou] = useState<Empresa | null>(null)
  const empresa = mudou ?? (estado.fase === 'pronto' ? estado.dados : null)
  return [empresa && empresa.situacao !== 'APROVADA' ? empresa : null, setMudou]
}

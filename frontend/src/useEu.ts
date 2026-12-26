import { useEffect, useState } from 'react'
import { api, CONTA_ATUALIZADA } from './api/cliente'
import type { Eu } from './api/tipos'
import { useRecurso } from './api/useRecurso'

/** Quem está logado. Mudou em outra parte da tela (o nome, o e-mail confirmado), quem mostra busca de novo. */
export function useEu(usuarioId: string | undefined) {
  const [eu, recarregarEu] = useRecurso(() => api<Eu>('GET', '/api/auth/eu'), [usuarioId])
  useEffect(() => {
    window.addEventListener(CONTA_ATUALIZADA, recarregarEu)
    return () => window.removeEventListener(CONTA_ATUALIZADA, recarregarEu)
  }, [recarregarEu])
  // Fica com o último enquanto busca de novo: o avatar não pisca vazio depois de salvar os dados.
  const [pessoa, setPessoa] = useState<Eu | null>(null)
  if (eu.fase === 'pronto' && eu.dados !== pessoa) setPessoa(eu.dados)
  return { eu, pessoa }
}

import { useCallback, useSyncExternalStore } from 'react'

/** Os mesmos cortes do CSS: a partir de 900px o layout é o de computador; a partir de 1200px cabe a lista de fretes ao lado do detalhe. */
const COMPUTADOR = '(min-width: 900px)'
const LISTA_AO_LADO = '(min-width: 1200px)'

function useConsulta(consulta: string) {
  const assinar = useCallback((avisar: () => void) => {
    const m = window.matchMedia(consulta)
    m.addEventListener('change', avisar)
    return () => m.removeEventListener('change', avisar)
  }, [consulta])
  return useSyncExternalStore(assinar, () => window.matchMedia(consulta).matches)
}

/** Só para o que o CSS não decide sozinho, como folha no celular e menu preso ao avatar no computador. */
export const useComputador = () => useConsulta(COMPUTADOR)
/** Em JS porque a lista tem o próprio pedido à API: onde não cabe, ela nem é buscada. */
export const useCabeListaAoLado = () => useConsulta(LISTA_AO_LADO)

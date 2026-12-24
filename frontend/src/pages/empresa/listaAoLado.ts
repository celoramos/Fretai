import { useOutletContext } from 'react-router-dom'

/** O frete aberto avisa quando mudou, e a lista ao lado se atualiza (FretesAoLado). Sem a lista na tela, não faz nada. */
export type ContextoDaLista = { aoMudarFrete: () => void }
export const useListaAoLado = () => useOutletContext<ContextoDaLista>()

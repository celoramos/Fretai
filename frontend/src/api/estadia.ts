import { estadiaDevida } from '../cobrancaDaEstadia'
import { api } from './cliente'
import type { CobrancaEstadia, Frete } from './tipos'
import { ouNulo } from './useRecurso'

export const caminhoDaEstadia = (freteId: string) => `/api/fretes/${freteId}/estadia/pagamento`

/** O Pix da estadia de um frete, ou null se ainda não foi gerado. Sem estadia a pagar, nem pergunta à API. */
export async function buscarEstadia(frete: Pick<Frete, 'id' | 'status' | 'estadia'>) {
  return estadiaDevida(frete) > 0 ? ouNulo(api<CobrancaEstadia>('GET', caminhoDaEstadia(frete.id))) : null
}

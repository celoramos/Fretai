/*
 * Os fretes da empresa, do jeito que a lista precisa: em grupos, pelo que pedem de quem está no escritório,
 * e com o que está parado esperando por ela.
 */
import type { Frete, StatusFrete } from './api/tipos'
import { reais } from './formato.ts'

export const GRUPOS: { id: string; rotulo: string; status: StatusFrete[] }[] = [
  { id: 'abertos', rotulo: 'Recebendo propostas', status: ['PUBLICADO', 'PROPOSTA_ENVIADA'] },
  { id: 'estrada', rotulo: 'Na estrada', status: ['ACEITO', 'EM_TRANSITO'] },
  { id: 'fechados', rotulo: 'Entregues e pagos', status: ['ENTREGUE', 'PAGO'] },
  { id: 'cancelados', rotulo: 'Cancelados', status: ['CANCELADO'] },
]

export const emGrupos = (fretes: Frete[]) =>
  GRUPOS.map((g) => ({ ...g, fretes: fretes.filter((f) => g.status.includes(f.status)) })).filter((g) => g.fretes.length > 0)

/** O valor fechado, o anunciado ou "A combinar", quando ainda não há número. */
export function valorDe(f: Frete) {
  const valor = f.valorAcordado ?? f.valorTotal ?? f.valor
  return valor != null && !(f.valorACombinar && !f.valorAcordado) ? `R$ ${reais(valor)}` : 'A combinar'
}

export interface Pendencia {
  tipo: 'pix' | 'propostas' | 'entrega'
  acao: string
  /** A aba do frete que resolve. */
  para: string
}

/** semPix: os fretes aceitos em que a cobrança ainda não foi paga. */
export function pendenciaDe(f: Pick<Frete, 'id' | 'status'>, semPix: ReadonlySet<string>): Pendencia | null {
  const rota = `/empresa/fretes/${f.id}`
  if (semPix.has(f.id)) return { tipo: 'pix', acao: 'Pagar o Pix', para: `${rota}?aba=pagamento` }
  if (f.status === 'PROPOSTA_ENVIADA') return { tipo: 'propostas', acao: 'Responder propostas', para: rota }
  if (f.status === 'ENTREGUE') return { tipo: 'entrega', acao: 'Conferir a entrega', para: `${rota}?aba=entrega` }
  return null
}

/**
 * Do mais urgente para o menos: Pix (o motorista não carrega sem ele), propostas (o motorista espera
 * resposta) e entregas para conferir (o prazo de contestar corre).
 */
const URGENCIA = ['pix', 'propostas', 'entrega']
export const pendencias = (fretes: Frete[], semPix: ReadonlySet<string>) =>
  fretes
    .flatMap((frete) => {
      const pendencia = pendenciaDe(frete, semPix)
      return pendencia ? [{ frete, ...pendencia }] : []
    })
    .sort((a, b) => URGENCIA.indexOf(a.tipo) - URGENCIA.indexOf(b.tipo))

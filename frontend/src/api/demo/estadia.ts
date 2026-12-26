/** O tempo parado nos fretes da demonstração. */
import { contaDaParada } from '../../estadia.ts'
import type { Estadia, ParadaEstadia } from '../tipos'
import { iso } from './relogio.ts'

/** Uma parada que já terminou: o motorista ficou `horas` parado e saiu em `saida` (em dias, como em iso). */
type ParadaDemo = { saida: number; horas: number }

/** A conta da API para as duas paradas de um frete entregue, pela mesma regra que a tela usa. */
export function estadia(capacidadeKg: number, coleta: ParadaDemo, entrega: ParadaDemo): Estadia {
  const base: Estadia = { coleta: null, entrega: null, capacidadeKg, baseCapacidade: capacidadeKg > 1500 ? 'VEICULO' : 'CATEGORIA', valorToneladaHora: 2.5, franquiaHoras: 5, total: null, aPagar: null }
  const parada = ({ saida, horas }: ParadaDemo): ParadaEstadia => {
    const p = { chegada: iso(saida - horas / 24), saida: iso(saida), minutos: Math.round(horas * 60), horasCobradas: 0, valor: null }
    const conta = contaDaParada(p, base, 0)
    return { ...p, horasCobradas: conta.horas, valor: conta.valor }
  }
  const paradas = { coleta: parada(coleta), entrega: parada(entrega) }
  const total = (paradas.coleta.valor ?? 0) + (paradas.entrega.valor ?? 0)
  return { ...base, ...paradas, total, aPagar: total }
}

/** O frete terminou: as paradas abertas acabam agora. Quem contratou deve o total, a não ser que outro tenha cancelado. */
export function fecharConta(e: Estadia | null | undefined, devida: boolean) {
  if (!e) return
  let total = 0
  for (const p of [e.coleta, e.entrega]) {
    if (!p) continue
    if (!p.saida) {
      const conta = contaDaParada(p, e, Date.now())
      Object.assign(p, { saida: iso(0), minutos: conta.minutos, horasCobradas: conta.horas, valor: conta.valor })
    }
    total += p.valor ?? 0
  }
  Object.assign(e, { total, aPagar: devida ? total : null })
}

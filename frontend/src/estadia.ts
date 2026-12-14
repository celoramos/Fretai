import type { Estadia, ParadaEstadia } from './api/tipos'

const MINUTO_MS = 60_000

/**
 * A conta de uma parada até a saída ou, com o motorista ainda parado, até agora: o cronômetro anda na tela
 * sem perguntar ao servidor. Mesma regra do backend (Lei 11.442/2007, art. 11): passadas as horas livres,
 * hora começada conta inteira, por tonelada de capacidade.
 */
export function contaDaParada(p: ParadaEstadia, e: Estadia, agoraMs: number) {
  const chegada = Date.parse(p.chegada)
  const minutos = p.saida ? p.minutos : Math.max(0, Math.floor((agoraMs - chegada) / MINUTO_MS))
  const livres = (e.franquiaHoras ?? 5) * 60
  const horas = minutos <= livres ? 0 : Math.ceil((minutos - livres) / 60)
  const valor = e.capacidadeKg == null || e.valorToneladaHora == null
    ? null
    : Math.round((e.capacidadeKg / 1000) * e.valorToneladaHora * horas * 100) / 100
  return { minutos, horas, valor, comecaEm: new Date(chegada + livres * MINUTO_MS).toISOString() }
}

/** "45 min", "2 h 05 min". */
export function duracao(minutos: number) {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, '0')} min`
}

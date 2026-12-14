import { type ContaViagem, calcularViagem } from './calculo'
import { lerReais } from './formato'

/** Consumo e diesel são do caminhão e da bomba de quem usa: ficam neste aparelho para a próxima conta. */
const CHAVE_CUSTOS = 'fretai.calculadora'

export interface Custos { consumo: string; diesel: string }

export function lerCustos(): Custos {
  try {
    return { consumo: '', diesel: '', ...JSON.parse(localStorage.getItem(CHAVE_CUSTOS) ?? '{}') }
  } catch {
    return { consumo: '', diesel: '' }
  }
}

export function guardarCustos(consumo: string, diesel: string) {
  try {
    localStorage.setItem(CHAVE_CUSTOS, JSON.stringify({ consumo, diesel }))
  } catch {
    // Sem armazenamento (aba anônima): a conta funciona igual, só não lembra na próxima vez.
  }
}

/** Texto do campo ("6,5") em número; vazio ou inválido vira null. */
export function numero(texto: string) {
  const n = lerReais(texto)
  return Number.isFinite(n) ? n : null
}

/**
 * A conta de uma oferta com os custos guardados, voltando vazio (o pior caso, que é o que o motorista precisa
 * saber antes de aceitar). Null sem consumo e diesel guardados, sem distância ou sem valor.
 */
export function contaDaOferta(custos: Custos, valor: number | null, distanciaKm: number | null): ContaViagem | null {
  if (valor == null) return null
  const conta = calcularViagem({
    valor, distanciaKm, consumoKmL: numero(custos.consumo), dieselLitro: numero(custos.diesel),
    pedagio: null, outros: null, voltaVazio: true,
  })
  return conta?.sobra == null ? null : conta
}

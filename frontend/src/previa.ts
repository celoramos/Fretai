/*
 * O resumo do frete antes de publicar: o que perguntar à API enquanto a empresa preenche, e como dizer o valor
 * dela perto do piso da ANTT. As contas (distância, eixos, piso) são da API, as mesmas do frete publicado.
 */
import { reais, TIPOS_CAMINHAO } from './formato.ts'
import type { Ponta } from './ponta'

/** Distância e piso vêm nulos quando o mapa não acha um dos CEPs. */
export interface Previa {
  coleta: { cidade: string; uf: string }
  entrega: { cidade: string; uf: string }
  distanciaKm: number | null
  distanciaEstimada: boolean | null
  pisoMinimo: number | null
  eixosConsiderados: number | null
  coeficientesDeExemplo: boolean | null
}

function cepInteiro(cep: string) {
  const digitos = cep.replace(/\D/g, '')
  return digitos.length === 8 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : null
}

/** null enquanto falta um número de um dos CEPs. ceps: só a rota, que não muda quando muda a carga ou o caminhão. */
export function consultaDaPrevia(r: { coleta: Ponta; entrega: Ponta; tipoCarga: string; veiculos: string[] }) {
  const coletaCep = cepInteiro(r.coleta.cep)
  const entregaCep = cepInteiro(r.entrega.cep)
  if (!coletaCep || !entregaCep) return null
  const q = new URLSearchParams({ coletaCep, entregaCep, tipoCargaAntt: r.tipoCarga })
  for (const v of [...r.veiculos].sort()) q.append('veiculosAceitos', v)
  return { ceps: `${coletaCep} ${entregaCep}`, consulta: q.toString() }
}

/** O valor oferecido com o adicional do dia, ao centavo como na API; null quando não há o que somar. */
export function comAdicional(valor: number, percentual: number | null | undefined) {
  if (!(valor > 0) || !percentual) return null
  const centavos = Math.round(valor * 100)
  const adicional = Math.round((centavos * percentual) / 100)
  return { adicional: adicional / 100, total: (centavos + adicional) / 100 }
}

/** A diferença entre o que o frete paga (com o adicional do dia) e o piso; null sem valor. exemplo: a tabela da ANTT ainda não foi preenchida. */
export function diferencaDoPiso({ valor, piso, exemplo }: { valor: number; piso: number; exemplo: boolean }) {
  if (!(valor > 0)) return null
  const centavos = Math.round((valor - piso) * 100)
  if (centavos === 0) return { texto: 'Igual ao piso', abaixo: false }
  const falta = Math.abs(centavos) / 100
  const quanto = `R$\u00a0${reais(falta)}`
  if (centavos > 0) return { texto: `${quanto} acima do piso`, abaixo: false }
  return { texto: `${quanto} abaixo do piso${exemplo ? '' : '. A lei não permite contratar por menos.'}`, abaixo: true }
}

/** O de menos eixos entre os marcados; null = nenhum marcado, qualquer um serve. */
export const menorCaminhao = (marcados: string[]) =>
  TIPOS_CAMINHAO.filter((t) => marcados.includes(t.valor)).sort((a, b) => a.eixos - b.eixos)[0]?.valor ?? null

/** Antes de um motorista aceitar, a API faz a conta com o menor caminhão que serve: é o piso mais baixo possível. */
export const eixosDoPiso = (eixos: number, caminhoesMarcados: number) =>
  `${eixos} eixos${caminhoesMarcados === 1 ? '' : ', o menor caminhão aceito'}`

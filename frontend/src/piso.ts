import type { Coeficiente, Frete, VeiculoResumo } from './api/tipos'
import { TIPOS_CAMINHAO } from './formato.ts'

const eixosDe = (v: VeiculoResumo) => v.numeroEixos ?? TIPOS_CAMINHAO.find((t) => t.valor === v.tipo)?.eixos ?? null

/**
 * O frete com o piso ANTT do caminhão que vai. O anúncio traz o do menor caminhão aceito, mas a API cobra o do
 * caminhão escolhido (Frete.eixosParaPiso): sem isto, a tela diria "acima do piso" numa proposta que ela recusa.
 */
export function comPisoDoVeiculo(frete: Frete, v: VeiculoResumo | null, tabela: Coeficiente[] | null): Frete {
  const { preco, distanciaKm, tipoCargaAntt } = frete
  const eixos = v && eixosDe(v)
  if (preco?.pisoMinimo == null || distanciaKm == null || eixos === preco.eixosConsiderados) return frete
  const linha = tabela?.find((c) => c.tipoCarga === tipoCargaAntt && c.numeroEixos === eixos)
  if (!linha) return frete
  const pisoMinimo = Math.round((distanciaKm * linha.ccd + linha.cc) * 100) / 100
  const valor = frete.valorTotal ?? frete.valor
  return {
    ...frete,
    preco: { ...preco, pisoMinimo, eixosConsiderados: linha.numeroEixos, coeficientesDeExemplo: linha.exemplo, abaixoDoPiso: valor != null && valor < pisoMinimo },
  }
}

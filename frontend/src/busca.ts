import type { Endereco, Frete, FreteEncontrado, Preco } from './api/tipos'

/* A lista de fretes do motorista: em que ordem, quanto paga por km e o que falta para o piso. */

export type Ordem = 'km' | 'valor' | 'perto'
export const ORDENS: { id: Ordem; rotulo: string }[] = [
  { id: 'km', rotulo: 'R$ por km' },
  { id: 'valor', rotulo: 'Valor' },
  { id: 'perto', rotulo: 'Mais perto' },
]

type ComValor = Pick<Frete, 'valor' | 'valorTotal' | 'valorACombinar'>

/** O que o frete paga, já com o adicional de feriado; null quando é a combinar. */
export const valorDoFrete = (f: ComValor) => (f.valorACombinar ? null : f.valorTotal ?? f.valor)

export function reaisPorKm(f: ComValor & Pick<Frete, 'distanciaKm'>): number | null {
  const valor = valorDoFrete(f)
  return valor == null || !f.distanciaKm ? null : valor / f.distanciaKm
}

/**
 * Primeiro o que ele pode levar, depois o que paga muito acima da média da rota (golpe comum, que senão abriria a
 * lista por R$ por km) e por último o que nenhum veículo dele leva. Dentro de cada grupo, a ordem escolhida; sem
 * valor vai para o fim, e empate fica com o mais perto.
 */
export function ordenar(achados: FreteEncontrado[], ordem: Ordem, leva: (f: Frete) => boolean): FreteEncontrado[] {
  const grupo = (f: Frete) => (!leva(f) ? 2 : f.preco?.acimaDaMedia ? 1 : 0)
  const nota = (f: Frete) => (ordem === 'perto' ? 0 : (ordem === 'km' ? reaisPorKm(f) : valorDoFrete(f)) ?? -1)
  return [...achados].sort((a, z) =>
    grupo(a.frete) - grupo(z.frete) || nota(z.frete) - nota(a.frete) || a.distanciaOrigemKm - z.distanciaOrigemKm)
}

/** O pedaço da largura que a estrada deste frete ocupa: o mais longo da lista ocupa tudo. */
export const fatiaDaEstrada = (km: number | null, maiorKm: number) => (km && maiorKm ? Math.min(1, km / maiorKm) : 0)

/** Quantos reais faltam para o piso ANTT; null quando não falta nada ou não há piso calculado. */
export const faltaParaOPiso = (preco: Preco | null, valor: number | null) =>
  (preco?.abaixoDoPiso && preco.pisoMinimo != null && valor != null ? preco.pisoMinimo - valor : null)

/** "Campinas para Santos"; dentro da mesma cidade, os bairros. */
export function rotaCurta({ coleta, entrega }: { coleta: Pick<Endereco, 'cidade' | 'bairro'>; entrega: Pick<Endereco, 'cidade' | 'bairro'> }) {
  if (coleta.cidade !== entrega.cidade) return `${coleta.cidade} para ${entrega.cidade}`
  return `${coleta.bairro || coleta.cidade} para ${entrega.bairro || entrega.cidade}`
}

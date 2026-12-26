import type { Endereco, Frete, FreteEncontrado, Preco } from './api/tipos'

/* A lista de fretes do motorista: em que ordem, quanto paga por km e o que falta para o piso. */

export type Ordem = 'km' | 'valor' | 'perto'
export const ORDENS: { id: Ordem; rotulo: string }[] = [
  { id: 'km', rotulo: 'R$ por km' },
  { id: 'valor', rotulo: 'Valor' },
  { id: 'perto', rotulo: 'Mais perto' },
]

/** Os raios que a busca e os avisos oferecem, em km. */
export const RAIOS = [10, 25, 50]
const RAIO_PADRAO = 25

export type Origem = { cep: string; lat: string | null; lng: string | null }
/** O que o motorista deixou no Perfil. */
export type Base = { cep: string | null; raioKm: number | null }

const raioDaTela = (km: number) => (RAIOS.includes(km) ? km : null)

/** O que está na URL vale mais (voltar do detalhe devolve a mesma lista); sem escolha nenhuma, a busca abre pelo Perfil. */
export function lerBusca(params: URLSearchParams, base: Base | null) {
  const [lat, lng] = [params.get('lat'), params.get('lng')]
  const gps = Boolean(lat && lng)
  const origem: Origem = { cep: params.get('cep') ?? (gps ? '' : base?.cep ?? ''), lat, lng }
  const raio = raioDaTela(Number(params.get('raio'))) ?? raioDaTela(base?.raioKm ?? 0) ?? RAIO_PADRAO
  return { raio, ordem: ORDENS.find((o) => o.id === params.get('ordem'))?.id ?? 'km', origem, gps }
}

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

/*
 * Modo demonstração (npm run demo): responde no lugar da API, no mesmo formato dos DTOs,
 * para ver as telas sem PostgreSQL. Estado em memória; recarregar a página volta ao início.
 * Os números são de exemplo, coerentes com o briefing (rotas reais, valores plausíveis).
 */
import { problema } from './demo/resposta'
import { despachar, type Contexto } from './demo/roteador'
import { rotasDoAdmin } from './demo/rotas/admin'
import { rotasDeRepasse } from './demo/rotas/repasses'
import { rotasDaConta } from './demo/rotas/conta'
import { rotaDoFrete } from './demo/rotas/frete'
import { rotasDeFretes } from './demo/rotas/fretes'
import { rotasDeNegociacao } from './demo/rotas/negociacao'
import { rotasDePerfis } from './demo/rotas/perfis'
import { rotasPublicas } from './demo/rotas/publicas'
import { rotasDeOcorrencia } from './demo/rotas/ocorrencias'
import { rotaDeConferencia, rotasDeRenda } from './demo/rotas/renda'

/** Depois do login, na mesma ordem em que a demonstração sempre conferiu as rotas. */
const rotasAutenticadas = [...rotasDaConta, ...rotasDeFretes, ...rotasDeOcorrencia, rotaDoFrete, ...rotasDeNegociacao, ...rotasDoAdmin, ...rotasDeRepasse, ...rotasDePerfis, ...rotasDeRenda]

const espera = () => new Promise((r) => setTimeout(r, 350 + Math.random() * 300))

export async function responderDemo(metodo: string, caminho: string, corpo: unknown, token?: string): Promise<Response> {
  await espera()
  const url = new URL(caminho, 'http://demo')
  const p = url.pathname
  const b = (corpo ?? {}) as Record<string, unknown>
  const c: Contexto = { metodo, p, url, b, corpo, token }

  const publica = despachar([...rotasPublicas, rotaDeConferencia], c)
  if (publica) return publica
  if (!token) return problema(401, 'Entre na sua conta', 'Faça login de novo.')

  return despachar(rotasAutenticadas, { ...c, token }) ?? problema(404, 'Fora da demonstração', `O modo demo não cobre ${metodo} ${p}.`)
}

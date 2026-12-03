/** Tabela de rotas da demonstração: a primeira que casar e responder vence, na ordem em que aparecem. */

export type Contexto = {
  metodo: string
  p: string
  url: URL
  b: Record<string, unknown>
  corpo: unknown
  token?: string
}
export type Autenticado = Contexto & { token: string }

export type Rota<C extends Contexto = Contexto> = {
  metodo?: string
  /** Caminho exato, expressão com grupos (os grupos chegam em m) ou um teste sobre o caminho. */
  caminho: string | RegExp | ((p: string) => boolean)
  quando?: (c: C, m: RegExpMatchArray) => boolean
  /** null: a rota casou mas não trata este caso, e a busca segue para as próximas. */
  responder: (c: C, m: RegExpMatchArray) => Response | null
}

const TUDO = /^.*$/

function casar(caminho: Rota['caminho'], p: string): RegExpMatchArray | null {
  if (typeof caminho === 'string') return caminho === p ? p.match(TUDO) : null
  if (typeof caminho === 'function') return caminho(p) ? p.match(TUDO) : null
  return p.match(caminho)
}

export function despachar<C extends Contexto>(rotas: Rota<C>[], c: C): Response | null {
  for (const rota of rotas) {
    if (rota.metodo && rota.metodo !== c.metodo) continue
    const m = casar(rota.caminho, c.p)
    if (!m || (rota.quando && !rota.quando(c, m))) continue
    const resposta = rota.responder(c, m)
    if (resposta) return resposta
  }
  return null
}

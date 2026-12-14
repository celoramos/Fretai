import type { Problema, Tokens } from './tipos'

const CHAVE_SESSAO = 'fretai.sessao'
export const MODO_DEMO = import.meta.env.VITE_DEMO === 'true'
/** Evento da janela: o nome de quem está logado mudou. Quem o mostra fora da página (o menu da conta) busca de novo. */
export const CONTA_ATUALIZADA = 'fretai:conta-atualizada'

export class ErroApi extends Error {
  readonly problema: Problema
  constructor(problema: Problema) {
    super(problema.detail || problema.title)
    this.problema = problema
  }
}

/** Qualquer falha vira Problema para a tela: a da API já vem pronta (rede incluída, ver api()); erro de código vira um genérico. */
export function comoProblema(falha: unknown, titulo = 'Erro'): Problema {
  return falha instanceof ErroApi ? falha.problema : { title: titulo, detail: falha instanceof Error ? falha.message : String(falha), status: 0 }
}

/** Sessão corrompida ou armazenamento bloqueado (aba anônima, cota cheia) vira "sem sessão", não tela branca. */
export function lerSessao(): Tokens | null {
  try {
    const bruto = localStorage.getItem(CHAVE_SESSAO)
    return bruto ? (JSON.parse(bruto) as Tokens) : null
  } catch {
    return null
  }
}

export function gravarSessao(tokens: Tokens | null) {
  if (tokens) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(tokens))
  else localStorage.removeItem(CHAVE_SESSAO)
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

async function transportar(metodo: Metodo, caminho: string, corpo?: unknown, token?: string): Promise<Response> {
  if (MODO_DEMO) {
    const { responderDemo } = await import('./demo')
    return responderDemo(metodo, caminho, corpo, token)
  }
  // Platform fact: com FormData (foto do canhoto) o navegador escreve o Content-Type com o boundary;
  // definir à mão quebra o envio.
  const arquivo = corpo instanceof FormData
  return fetch(caminho, {
    method: metodo,
    headers: {
      ...(corpo !== undefined && !arquivo ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: corpo === undefined ? undefined : arquivo ? corpo : JSON.stringify(corpo),
    // Na estrada a resposta pode nunca chegar: sem prazo, o botão ficava em "Enviando…" para sempre.
    // Foto sobe devagar no 3G, por isso o prazo dela é maior.
    signal: AbortSignal.timeout(arquivo ? PRAZO_ARQUIVO_MS : PRAZO_MS),
  })
}

const PRAZO_MS = 20_000
const PRAZO_ARQUIVO_MS = 60_000

async function lerProblema(resposta: Response): Promise<Problema> {
  try {
    const corpo = await resposta.json()
    return {
      title: corpo.title ?? 'Erro', detail: corpo.detail ?? '', status: resposta.status, erros: corpo.erros,
      codigo: corpo.codigo, email: corpo.email, nome: corpo.nome,
    }
  } catch {
    // Resposta sem corpo de problema: veio do proxy ou de uma queda, não da regra de negócio.
    return resposta.status === 429
      ? { title: 'Muitas tentativas', detail: 'Espere alguns minutos e tente de novo.', status: 429 }
      : resposta.status >= 500
        ? { title: 'O Fretaí está com problema agora', detail: 'Não foi culpa sua. Tente de novo em alguns minutos.', status: resposta.status }
        : { title: 'Não deu certo', detail: 'Tente de novo. Se continuar, saia e entre de novo no app.', status: resposta.status }
  }
}

let renovacao: Promise<Tokens | null> | null = null

/** Troca o refresh token por um par novo. Chamadas simultâneas esperam a mesma renovação. */
function renovar(): Promise<Tokens | null> {
  const atual = lerSessao()
  if (!atual) return Promise.resolve(null)
  renovacao ??= transportar('POST', '/api/auth/refresh', { refreshToken: atual.refreshToken })
    .then(async (r) => {
      const novos = r.ok ? ((await r.json()) as Tokens) : null
      gravarSessao(novos)
      if (!novos) window.dispatchEvent(new Event('fretai:sessao-expirada'))
      return novos
    })
    .finally(() => {
      renovacao = null
    })
  return renovacao
}

export async function api<T>(metodo: Metodo, caminho: string, corpo?: unknown): Promise<T> {
  let resposta: Response
  try {
    resposta = await transportar(metodo, caminho, corpo, lerSessao()?.accessToken)
    if (resposta.status === 401 && lerSessao()) {
      const novos = await renovar()
      if (novos) resposta = await transportar(metodo, caminho, corpo, novos.accessToken)
    }
  } catch (falha) {
    // Prazo estourado é diferente de sem rede: o pedido pode ter chegado. Quem cria algo (frete, proposta)
    // confere antes de mandar de novo, para não criar duas vezes.
    const demorou = falha instanceof DOMException && falha.name === 'TimeoutError'
    throw new ErroApi(demorou
      ? { title: 'Demorou demais', detail: metodo === 'GET' ? 'O sinal está fraco. Tente de novo.' : 'O sinal está fraco e não deu para saber se chegou. Confira antes de mandar de novo.', status: 0 }
      : { title: 'Sem conexão', detail: 'Não foi possível falar com o Fretaí. Confira o sinal e tente de novo.', status: 0 })
  }
  if (!resposta.ok) throw new ErroApi(await lerProblema(resposta))
  if (resposta.status === 204) return undefined as T
  return (await resposta.json()) as T
}

export async function entrar(email: string, senha: string): Promise<Tokens> {
  const tokens = await api<Tokens>('POST', '/api/auth/login', { email, senha })
  gravarSessao(tokens)
  return tokens
}

/** Entrar com a credencial do botão do Google. Sem conta, a API responde 404 com codigo CADASTRO_NECESSARIO. */
export async function entrarComGoogle(credencial: string): Promise<Tokens> {
  const tokens = await api<Tokens>('POST', '/api/auth/google', { credencial })
  gravarSessao(tokens)
  return tokens
}

export async function sair() {
  const atual = lerSessao()
  if (atual) {
    // Revogar no servidor é cortesia; a sessão local sai de qualquer jeito.
    await api('POST', '/api/auth/logout', { refreshToken: atual.refreshToken }).catch(() => undefined)
  }
  gravarSessao(null)
}

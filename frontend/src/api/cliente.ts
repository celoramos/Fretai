import type { Conta, Problema, Tokens } from './tipos'

/*
 * A sessão fica em três lugares: o refresh token num cookie httpOnly, que só o servidor lê; o access token (15 min)
 * na memória desta aba; e no localStorage só quem é a conta, para a tela certa abrir antes da primeira resposta.
 * Assim, um script que entrasse na página não acha no navegador uma sessão para levar embora.
 */
const CHAVE_CONTA = 'fretai.conta'
const CHAVE_SAIDA = 'fretai.saida-pendente'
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

let acesso: { token: string; usuarioId: string } | null = null

/** Conta corrompida ou armazenamento bloqueado (aba anônima, cota cheia) vira "sem sessão", não tela branca. */
export function lerConta(): Conta | null {
  try {
    const bruto = localStorage.getItem(CHAVE_CONTA)
    return bruto ? (JSON.parse(bruto) as Conta) : null
  } catch {
    return null
  }
}

function guardarSessao(tokens: Tokens | null) {
  acesso = tokens && { token: tokens.accessToken, usuarioId: tokens.usuarioId }
  if (tokens) {
    const conta: Conta = { usuarioId: tokens.usuarioId, papel: tokens.papel, empresaId: tokens.empresaId }
    localStorage.setItem(CHAVE_CONTA, JSON.stringify(conta))
  } else localStorage.removeItem(CHAVE_CONTA)
}

/** Avisa quando outra aba entra, sai ou troca de conta: as abas dividem o mesmo cookie. Devolve como parar de ouvir. */
export function aoMudarEmOutraAba(mudou: (conta: Conta | null) => void) {
  const ouvir = (e: StorageEvent) => {
    if (e.key === CHAVE_CONTA || e.key === null) mudou(lerConta())
  }
  window.addEventListener('storage', ouvir)
  return () => window.removeEventListener('storage', ouvir)
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

async function transportar(metodo: Metodo, caminho: string, corpo?: unknown, { token, captcha }: { token?: string; captcha?: string } = {}): Promise<Response> {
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
      ...(captcha ? { 'X-Captcha': captcha } : {}),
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

/**
 * O cookie é trocado a cada renovação. Duas abas trocando ao mesmo tempo mandariam o mesmo cookie duas vezes, então
 * quem mexe nele espera a vez. Sem a trava (navegador antigo, página sem https), o servidor ainda aceita o cookie
 * anterior por um minuto.
 */
function umaAbaPorVez<T>(acao: () => Promise<T>): Promise<T> {
  return 'locks' in navigator ? navigator.locks.request('fretai-sessao', acao) : acao()
}

let renovacao: Promise<string | undefined> | null = null

/** Access token novo a partir do cookie. Chamadas simultâneas esperam a mesma renovação. */
function renovar(): Promise<string | undefined> {
  renovacao ??= umaAbaPorVez(async () => {
    const resposta = await transportar('POST', '/api/auth/refresh')
    if (resposta.status === 401) {
      guardarSessao(null)
      window.dispatchEvent(new Event('fretai:sessao-expirada'))
      return undefined
    }
    // API reiniciando ou sobrecarregada não é fim de sessão: a tela mostra o erro e a pessoa segue logada.
    if (!resposta.ok) throw new ErroApi(await lerProblema(resposta))
    const tokens = (await resposta.json()) as Tokens
    guardarSessao(tokens)
    return tokens.accessToken
  }).finally(() => {
    renovacao = null
  })
  return renovacao
}

/** O token desta aba, ou um novo: ao abrir a página não há nenhum, e outra aba pode ter trocado de conta. */
async function tokenAtual(): Promise<string | undefined> {
  const conta = lerConta()
  if (!conta) return undefined
  return acesso?.usuarioId === conta.usuarioId ? acesso.token : renovar()
}

/** captcha: o token de provarQueEGente, nas rotas abertas que o pedem. */
export async function api<T>(metodo: Metodo, caminho: string, corpo?: unknown, captcha?: string): Promise<T> {
  let resposta: Response
  try {
    const token = await tokenAtual()
    resposta = await transportar(metodo, caminho, corpo, { token, captcha })
    if (resposta.status === 401 && token) {
      const novo = await renovar()
      if (novo) resposta = await transportar(metodo, caminho, corpo, { token: novo })
    }
  } catch (falha) {
    if (falha instanceof ErroApi) throw falha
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

async function abrirSessao(caminho: string, corpo: unknown): Promise<Conta> {
  // A saída que ficou pendente termina antes: depois do login, ela encerraria a sessão nova.
  await saidaPendente
  const tokens = await api<Tokens>('POST', caminho, corpo)
  localStorage.removeItem(CHAVE_SAIDA)
  guardarSessao(tokens)
  return tokens
}

export function entrar(email: string, senha: string): Promise<Conta> {
  return abrirSessao('/api/auth/login', { email, senha })
}

/** Entrar com a credencial do botão do Google. Sem conta, a API responde 404 com codigo CADASTRO_NECESSARIO. */
export function entrarComGoogle(credencial: string): Promise<Conta> {
  return abrirSessao('/api/auth/google', { credencial })
}

/** Só o servidor apaga o cookie. Sem rede na hora de sair, fica a marca e o app tenta de novo quando abrir. */
async function encerrarNoServidor() {
  try {
    const resposta = await umaAbaPorVez(() => transportar('POST', '/api/auth/logout'))
    if (resposta.ok) localStorage.removeItem(CHAVE_SAIDA)
  } catch {
    // A marca continua lá.
  }
}

export async function sair() {
  localStorage.setItem(CHAVE_SAIDA, '1')
  guardarSessao(null)
  await encerrarNoServidor()
}

/** Roda quando o app abre: termina uma saída que ficou sem rede e apaga os tokens que a versão anterior guardava aqui. */
function arrumarSessaoAnterior(): Promise<void> | null {
  try {
    localStorage.removeItem('fretai.sessao')
    return localStorage.getItem(CHAVE_SAIDA) ? encerrarNoServidor() : null
  } catch {
    return null
  }
}
const saidaPendente = arrumarSessaoAnterior()

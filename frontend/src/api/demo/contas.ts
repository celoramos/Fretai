/** Contas, login e a troca de senha da demonstração. */
import type { Tokens } from '../tipos'
import { problema } from './resposta'
import { E1, M1, U_ADMIN, U_CLIENTE, U_EMPRESA } from './semente'

/**
 * Esqueci a senha: o link da demonstração usa o token "demo" e troca a senha da última conta que pediu.
 * O e-mail fica no localStorage porque o link abre a página de novo, como o link de um e-mail abriria.
 */
export const CHAVE_LINK = 'fretai.demo.emailDoLink'
export const emailDoLink = {
  ler: () => localStorage.getItem(CHAVE_LINK),
  gravar: (email: string) => localStorage.setItem(CHAVE_LINK, email),
}

// ---------- contas (login e cadastro) ----------

/**
 * Contas da demonstração. O cadastro acrescenta aqui; toda conta nova vê os dados do motorista ou da
 * empresa de exemplo. As novas ficam no localStorage para sobreviver a um F5 (o resto do demo não precisa).
 */
export type ContaDemo = { senha: string | null; papel: 'MOTORISTA' | 'EMPRESA' | 'CLIENTE' | 'ADMIN'; faltaConfirmar?: boolean }
export const CHAVE_CONTAS = 'fretai.demo.contas'
export const contas: Record<string, ContaDemo> = {
  'motorista@demo.fretai': { senha: 'demo123', papel: 'MOTORISTA' },
  'empresa@demo.fretai': { senha: 'demo123', papel: 'EMPRESA' },
  'cliente@demo.fretai': { senha: 'demo123', papel: 'CLIENTE' },
  'admin@demo.fretai': { senha: 'demo123', papel: 'ADMIN' },
  ...(JSON.parse(localStorage.getItem(CHAVE_CONTAS) ?? '{}') as Record<string, ContaDemo>),
}
export function guardarConta(email: string, conta: ContaDemo) {
  contas[email] = conta
  const novas = JSON.parse(localStorage.getItem(CHAVE_CONTAS) ?? '{}') as Record<string, ContaDemo>
  localStorage.setItem(CHAVE_CONTAS, JSON.stringify({ ...novas, [email]: conta }))
}
/** A conta fechada sai daqui. As quatro de exemplo voltam ao recarregar a página, como o resto da demonstração. */
export function apagarConta(email: string) {
  Reflect.deleteProperty(contas, email)
  const novas = JSON.parse(localStorage.getItem(CHAVE_CONTAS) ?? '{}') as Record<string, ContaDemo>
  Reflect.deleteProperty(novas, email)
  localStorage.setItem(CHAVE_CONTAS, JSON.stringify(novas))
}

/** O token só diz o papel; quem entrou por último diz qual das contas dele é, para a senha e o e-mail a confirmar. */
const CHAVE_LOGADO = 'fretai.demo.logado'
export const gravarLogado = (email: string) => localStorage.setItem(CHAVE_LOGADO, email)
export function contaLogada(papel?: ContaDemo['papel']) {
  const email = localStorage.getItem(CHAVE_LOGADO) ?? ''
  if (contas[email] && (!papel || contas[email].papel === papel)) return { email, conta: contas[email] }
  const primeira = Object.entries(contas).find(([, c]) => c.papel === papel)
  return primeira ? { email: primeira[0], conta: primeira[1] } : null
}
export const papelDo = (token: string) => token.replace('demo-', '').toUpperCase() as ContaDemo['papel']

// O botão do Google da demonstração (components/BotaoGoogle.tsx) manda esta mesma credencial.
export const CREDENCIAL_GOOGLE_DEMO = 'demo-google'
export const GOOGLE_DEMO = { email: 'voce@gmail.com', nome: 'Você (Google de demonstração)' }

export function tokensDe(papel: ContaDemo['papel']): Tokens {
  const usuario = { MOTORISTA: M1, EMPRESA: U_EMPRESA, CLIENTE: U_CLIENTE, ADMIN: U_ADMIN }[papel]
  return {
    accessToken: `demo-${papel.toLowerCase()}`, tokenType: 'Bearer',
    expiresIn: 900, usuarioId: usuario, papel, empresaId: papel === 'EMPRESA' ? E1 : null,
  }
}
export const soAdmin = (token: string | undefined) =>
  token === 'demo-admin' ? null : problema(403, 'Você não tem acesso a isso', 'Só o administrador do Fretaí faz isso.')

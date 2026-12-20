import { ErroApi, MODO_DEMO } from './api/cliente'

/*
 * Prova de que é gente (Cloudflare Turnstile), nas telas que criam conta ou pedem e-mail. Só existe com
 * VITE_TURNSTILE_SITE_KEY; a API confere o token (CaptchaConfig). O widget nasce na hora do envio: cada tentativa
 * ganha um token novo, porque cada um vale uma vez só. Quase sempre ninguém vê nada; quando a Cloudflare desconfia,
 * a caixinha aparece no lugar reservado.
 */
const CHAVE = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined

interface Turnstile {
  render(lugar: HTMLElement, opcoes: Record<string, unknown>): string
  remove(id: string): void
}
declare global {
  interface Window { turnstile?: Turnstile }
}

let script: Promise<Turnstile> | null = null
function carregar(): Promise<Turnstile> {
  script ??= new Promise((resolve, reject) => {
    const falhar = () => { script = null; reject(semCaptcha()) }
    const el = document.createElement('script')
    el.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    el.async = true
    el.onload = () => (window.turnstile ? resolve(window.turnstile) : falhar())
    el.onerror = falhar
    document.head.appendChild(el)
  })
  return script
}

const semCaptcha = () => new ErroApi({
  title: 'A verificação contra robôs não abriu', status: 0,
  detail: 'Confira o sinal e tente de novo. Se usa bloqueador de anúncios, desligue nesta página.',
})

/** O token para mandar com o pedido, ou nada quando a verificação está desligada. O formulário tem um <div className="captcha" />. */
export async function provarQueEGente(formulario: HTMLFormElement | null | undefined): Promise<string | undefined> {
  const lugar = formulario?.querySelector<HTMLElement>('.captcha')
  if (!CHAVE || MODO_DEMO || !lugar) return undefined
  const turnstile = await carregar()
  return new Promise((resolve, reject) => {
    // No celular o botão fica preso embaixo e cobriria a caixinha: quando ela ganha altura, vem para o meio da tela.
    const apareceu = new ResizeObserver(() => { if (lugar.offsetHeight > 0) lugar.scrollIntoView({ block: 'center' }) })
    apareceu.observe(lugar)
    const terminar = (token?: string) => {
      apareceu.disconnect()
      turnstile.remove(id)
      if (token) resolve(token)
      else reject(semCaptcha())
      return true
    }
    const id = turnstile.render(lugar, {
      sitekey: CHAVE,
      appearance: 'interaction-only',
      language: 'pt-BR',
      theme: document.documentElement.dataset.tema === 'escuro' ? 'dark' : 'light',
      callback: terminar,
      'error-callback': () => terminar(),
      'timeout-callback': () => terminar(),
      'unsupported-callback': () => terminar(),
    })
  })
}

import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, comoProblema } from '../../../api/cliente'
import type { Frete, Problema } from '../../../api/tipos'
import { DESENHADOS, DO_PASSO_1, enviarFotos, errosDoPasso1, MAX_FOTOS, montarPedido, type Rascunho } from './pedido'

/* O que a tela de pedir frete guarda e faz, fora do desenho: o passo na URL, as fotos e o envio. */

export type Muda = <K extends keyof Rascunho>(campo: K) => (valor: Rascunho[K]) => void

/** No celular, o passo vai na URL para o voltar do navegador voltar ao passo 1. */
export function usePassoNaUrl(computador: boolean) {
  const [params, setParams] = useSearchParams()
  const passo: 1 | 2 = !computador && params.get('passo') === '2' ? 2 : 1

  function irPara(n: 1 | 2, trocar = false) {
    const novos = new URLSearchParams(params)
    if (n === 2) novos.set('passo', '2')
    else novos.delete('passo')
    setParams(novos, { replace: trocar })
    window.scrollTo({ top: 0 })
  }

  return { params, passo, irPara }
}

/** Até cinco fotos, com miniatura. As miniaturas são URLs do navegador: liberadas quando a foto sai ou a página fecha. */
export function useFotosDoPedido() {
  const [fotos, setFotos] = useState<{ arquivo: File; url: string }[]>([])
  const [erroFotos, setErroFotos] = useState<string | null>(null)
  const urls = useRef(fotos)
  useEffect(() => {
    urls.current = fotos
  })
  useEffect(() => () => urls.current.forEach((f) => URL.revokeObjectURL(f.url)), [])

  function escolherFotos(lista: FileList | null) {
    if (!lista) return
    const novas = [...lista].filter((f) => f.type === 'image/jpeg' || f.type === 'image/png')
    const cabem = MAX_FOTOS - fotos.length
    setErroFotos(novas.length > cabem ? `Escolha até ${MAX_FOTOS} fotos.` : novas.length < lista.length ? 'As fotos têm que ser JPEG ou PNG.' : null)
    setFotos((x) => [...x, ...novas.slice(0, Math.max(cabem, 0)).map((arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }))])
  }
  function tirarFoto(i: number) {
    URL.revokeObjectURL(fotos[i].url)
    setFotos((x) => x.filter((_, j) => j !== i))
    setErroFotos(null)
  }

  return { fotos, erroFotos, escolherFotos, tirarFoto }
}
export type FotosDoPedido = ReturnType<typeof useFotosDoPedido>

/** Conferir o passo 1, mandar o pedido e as fotos, e levar o foco ao primeiro erro. */
export function useEnvioDoPedido({ r, fotos, computador, passo, irPara, usuarioId }: {
  r: Rascunho
  fotos: { arquivo: File }[]
  computador: boolean
  passo: 1 | 2
  irPara: (n: 1 | 2, trocar?: boolean) => void
  usuarioId: string
}) {
  const navegar = useNavigate()
  // Depois da primeira tentativa, os erros do passo 1 acompanham o que a pessoa corrige.
  const [tentou, setTentou] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const [enviando, setEnviando] = useState(false)
  const pedindo = useRef(false)
  const formulario = useRef<HTMLFormElement>(null)

  function focarPrimeiroErro() {
    requestAnimationFrame(() => {
      const primeiro = formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ;(primeiro ?? document.getElementById('erro-pedir'))?.focus()
    })
  }

  function continuar() {
    const e = errosDoPasso1(r)
    setTentou(true)
    setProblema(null)
    if (Object.keys(e).length) return focarPrimeiroErro()
    irPara(2)
  }

  async function pedir(e: FormEvent) {
    e.preventDefault()
    if (pedindo.current) return
    if (passo === 1 && !computador) return continuar()
    const doPasso1 = errosDoPasso1(r)
    setTentou(true)
    if (Object.keys(doPasso1).length) {
      if (!computador) irPara(1)
      return focarPrimeiroErro()
    }
    await enviar()
  }

  async function enviar() {
    pedindo.current = true
    setEnviando(true)
    setProblema(null)
    const pedido = montarPedido(r, usuarioId)
    let novo: Frete
    try {
      novo = await api<Frete>('POST', '/api/fretes', pedido)
    } catch (falha) {
      return falhou(comoProblema(falha))
    }
    const falharam = await enviarFotos(novo.id, fotos)
    navegar(`/cliente/fretes/${novo.id}`, { state: { publicado: true, fotosQueFalharam: falharam || undefined } })
  }

  function falhou(p: Problema) {
    setProblema(p)
    setEnviando(false)
    pedindo.current = false
    // No celular, erro de um campo do passo 1 leva de volta a ele.
    if (!computador && passo === 2 && Object.keys(p.erros ?? {}).some((c) => DO_PASSO_1.includes(c))) irPara(1)
    focarPrimeiroErro()
  }

  return { tentou, problema, enviando, formulario, continuar, pedir }
}

/** O erro de cada campo: o da conferência local do passo 1 primeiro, senão o que a API devolveu. */
export function errosDoFormulario(locais: Record<string, string>, problema: Problema | null) {
  const erro = (...campos: string[]) => campos.map((c) => locais[c] ?? problema?.erros?.[c]).find(Boolean)
  const invalido = (c: string) => (erro(c) ? true : undefined)
  const descrito = (c: string, ajuda?: string) => (erro(c) ? `${c.replace('.', '-')}-erro` : ajuda)
  const soltos = Object.entries(problema?.erros ?? {}).filter(([c]) => !DESENHADOS.has(c)).map(([, m]) => m)
  return { erro, invalido, descrito, soltos }
}

export type Formulario = { r: Rascunho; muda: Muda } & Omit<ReturnType<typeof errosDoFormulario>, 'soltos'>

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { aoMudarEmOutraAba, entrar as entrarApi, entrarComGoogle as entrarComGoogleApi, lerConta, sair as sairApi } from './api/cliente'
import type { Conta } from './api/tipos'
import { apagarRascunhos } from './rascunhoDaEntrega'

type Tema = 'claro' | 'escuro'

interface Sessao {
  conta: Conta | null
  entrar: (email: string, senha: string) => Promise<Conta>
  entrarComGoogle: (credencial: string) => Promise<Conta>
  /** O aviso aparece na tela de entrar, para onde a saída leva. */
  sair: (aviso?: string) => Promise<void>
  avisoDaSaida: string | null
  tema: Tema
  alternarTema: () => void
}

const Contexto = createContext<Sessao | null>(null)
const CHAVE_TEMA = 'fretai.tema'

/** Motorista abre no escuro (cabine, noite, bateria); empresa e tela de login abrem no claro. */
const temaPadrao = (c: Conta | null): Tema => (c?.papel === 'MOTORISTA' ? 'escuro' : 'claro')

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [conta, setConta] = useState<Conta | null>(lerConta)
  const [avisoDaSaida, setAvisoDaSaida] = useState<string | null>(null)
  const [escolhaTema, setEscolhaTema] = useState<Tema | null>(() => localStorage.getItem(CHAVE_TEMA) as Tema | null)
  const tema = escolhaTema ?? temaPadrao(conta)

  useEffect(() => {
    const raiz = document.documentElement
    raiz.dataset.tema = tema
    // A barra de status segue o tema do app, não o do sistema: o motorista abre no escuro mesmo com o
    // celular no claro. As duas meta theme-color (uma por prefers-color-scheme) recebem o fundo do tema.
    const fundo = getComputedStyle(raiz).getPropertyValue('--cor-fundo').trim()
    if (fundo) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', fundo))
  }, [tema])

  useEffect(() => {
    const expirou = () => setConta(null)
    window.addEventListener('fretai:sessao-expirada', expirou)
    return () => window.removeEventListener('fretai:sessao-expirada', expirou)
  }, [])

  useEffect(() => aoMudarEmOutraAba(setConta), [])

  const entrar = useCallback(async (email: string, senha: string) => {
    const nova = await entrarApi(email, senha)
    setConta(nova)
    return nova
  }, [])

  const entrarComGoogle = useCallback(async (credencial: string) => {
    const nova = await entrarComGoogleApi(credencial)
    setConta(nova)
    return nova
  }, [])

  const sair = useCallback(async (aviso?: string) => {
    void apagarRascunhos()
    await sairApi()
    setAvisoDaSaida(aviso ?? null)
    setConta(null)
  }, [])

  const alternarTema = useCallback(() => {
    const proximo = tema === 'escuro' ? 'claro' : 'escuro'
    localStorage.setItem(CHAVE_TEMA, proximo)
    setEscolhaTema(proximo)
  }, [tema])

  return <Contexto.Provider value={{ conta, entrar, entrarComGoogle, sair, avisoDaSaida, tema, alternarTema }}>{children}</Contexto.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSessao() {
  const s = useContext(Contexto)
  if (!s) throw new Error('useSessao fora do ProvedorSessao')
  return s
}

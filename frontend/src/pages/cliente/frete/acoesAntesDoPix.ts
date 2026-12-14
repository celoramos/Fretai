import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from 'react'
import { api, comoProblema } from '../../../api/cliente'
import type { Frete, Pagamento, PerfilMotorista, Proposta } from '../../../api/tipos'
import { useRecurso } from '../../../api/useRecurso'

/* O estado e as ações do pedido antes do Pix: a cobrança, os toques que não podem repetir, cancelar e as propostas. */

const CONSULTA_PIX_MS = 4000

/** A cobrança Pix, a folha com o QR Code e o código copiado. */
export function usePix(freteId: string, inicial: Pagamento | null) {
  const [pagamento, setPagamento] = useState<Pagamento | null>(inicial)
  const [pixAberto, setPixAberto] = useState(false)
  const [copiado, setCopiado] = useState(false)

  /** Cobrança nova, ou a pendente que já existe; abre a folha com o QR Code. */
  async function abrirPix() {
    const atual = await api<Pagamento>('GET', `/api/fretes/${freteId}/pagamento`).catch(() => null)
    const cobranca = atual && atual.status === 'PENDENTE' ? atual : await api<Pagamento>('POST', `/api/fretes/${freteId}/pagamento`)
    setPagamento(cobranca)
    setCopiado(false)
    setPixAberto(true)
  }

  function copiar() {
    if (!pagamento?.pixCopiaECola) return
    setCopiado(true)
    // Sem permissão de área de transferência, o código continua na tela para copiar à mão.
    navigator.clipboard?.writeText(pagamento.pixCopiaECola).catch(() => undefined)
  }

  return { pagamento, setPagamento, pixAberto, setPixAberto, copiado, abrirPix, copiar }
}

/** Uma chamada por vez: o toque duplo em Aceitar ou Pagar não manda a segunda. */
export function useUmaPorVez() {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const travado = useRef(false)
  const [erro, setErro] = useState<string | null>(null)

  async function uma(chave: string, fazer: () => Promise<void>) {
    if (travado.current) return
    travado.current = true
    setOcupado(chave)
    setErro(null)
    try {
      await fazer()
    } catch (falha) {
      setErro(comoProblema(falha).detail)
    } finally {
      travado.current = false
      setOcupado(null)
    }
  }

  return { ocupado, erro, uma }
}

export function useCancelamento(frete: Frete, setFrete: Dispatch<SetStateAction<Frete>>) {
  const [cancelarAberto, setCancelarAberto] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const [erroCancelar, setErroCancelar] = useState<string | null>(null)

  async function cancelar(motivo: string) {
    setCancelando(true)
    setErroCancelar(null)
    try {
      await api('POST', `/api/fretes/${frete.id}/cancelamento`, { motivo })
      setFrete({ ...frete, status: 'CANCELADO', motivoCancelamento: motivo })
      setCancelarAberto(false)
    } catch (falha) {
      setErroCancelar(comoProblema(falha).detail)
    } finally {
      setCancelando(false)
    }
  }

  return { cancelarAberto, setCancelarAberto, cancelando, erroCancelar, cancelar }
}

/** As propostas ainda abertas, tirando as que a pessoa recusou nesta tela. */
export function usePropostasAbertas(frete: Frete, recusadas: string[]) {
  const [propostasEstado] = useRecurso(
    () => (frete.status === 'PROPOSTA_ENVIADA' ? api<Proposta[]>('GET', `/api/fretes/${frete.id}/propostas`) : Promise.resolve([] as Proposta[])),
    [frete.id, frete.status],
  )
  const propostas = propostasEstado.fase === 'pronto'
    ? propostasEstado.dados.filter((p) => p.status === 'ENVIADA' && !recusadas.includes(p.id)) : []
  return { propostasEstado, propostas }
}

/** Nota e fretes de quem aparece na tela: as propostas e o motorista que aceitou. */
export function usePerfis(propostas: Proposta[], motorista: Frete['motorista']) {
  const ids = [...new Set([...propostas.map((p) => p.motorista.id), ...(motorista ? [motorista.id] : [])])]
  const [perfisEstado] = useRecurso(async () => {
    const lista = await Promise.all(ids.map((id) => api<PerfilMotorista>('GET', `/api/motoristas/${id}/perfil`).catch(() => null)))
    return Object.fromEntries(lista.filter((p): p is PerfilMotorista => p != null).map((p) => [p.id, p]))
  }, [ids.join()])
  const perfis = perfisEstado.fase === 'pronto' ? perfisEstado.dados : {}
  return perfis
}

/** O Pix confirma por webhook: com a folha aberta e a cobrança pendente, a tela pergunta ao Fretaí a cada 4 s. */
export function useConsultaPix(pendente: boolean, freteId: string, setPagamento: (p: Pagamento) => void) {
  useEffect(() => {
    if (!pendente) return
    const t = setInterval(() => {
      api<Pagamento>('GET', `/api/fretes/${freteId}/pagamento`).then(setPagamento).catch(() => undefined)
    }, CONSULTA_PIX_MS)
    return () => clearInterval(t)
  }, [pendente, freteId, setPagamento])
}

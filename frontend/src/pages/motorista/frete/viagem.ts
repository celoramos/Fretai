import { useEffect, useState } from 'react'
import { api, comoProblema } from '../../../api/cliente'
import type { Frete, Pagamento } from '../../../api/tipos'
import { posicaoAtual } from '../../../geo'
import { passoDoMotorista } from '../../../passo'
import { pixGarantido } from '../../../situacao'
import { type Dados, nomeCurto, talvez } from './dados'

/* O estado do frete fechado, fora do desenho: o Pix que chega, a chegada pelo GPS, a saída e a desistência. */

const CONSULTA_PIX_MS = 4000

/** Tudo o que a frase, o painel e a estrada precisam. passo: null na vitrine, cancelado ou com outro motorista. */
export function useViagem(dados: Dados, meu: boolean, aoMudar: () => void) {
  const { frete } = dados
  const [agora] = useState(() => Date.now())
  const pagamento = usePagamentoVivo(frete, meu, dados.pagamento)
  const chegada = useChegada(frete.id, aoMudar)
  const inicio = useInicio(frete.id, aoMudar)
  const desistencia = useDesistencia(frete.id, pixGarantido(pagamento))
  const emCurso = meu && !desistencia.desistiu && ['ACEITO', 'EM_TRANSITO', 'ENTREGUE', 'PAGO'].includes(frete.status)
  const passo = emCurso ? passoDoMotorista({ frete, pagamento, pulou: chegada.pulou, quem: nomeCurto(frete) }, agora) : null
  return { pagamento, chegada, inicio, desistencia, passo }
}
export type Viagem = ReturnType<typeof useViagem>

/** Fechado e sem Pix: a tela pergunta ao Fretaí a cada 4 s, só enquanto está aberta. */
function usePagamentoVivo(frete: Frete, meu: boolean, inicial: Pagamento | null) {
  const [pagamento, setPagamento] = useState(inicial)
  const esperando = meu && frete.status === 'ACEITO' && !pixGarantido(pagamento)
  useEffect(() => {
    if (!esperando) return
    const t = setInterval(() => talvez(api<Pagamento>('GET', `/api/fretes/${frete.id}/pagamento`)).then((p) => p && setPagamento(p)).catch(() => undefined), CONSULTA_PIX_MS)
    return () => clearInterval(t)
  }, [esperando, frete.id])
  return pagamento
}

/**
 * Marcar a chegada pelo GPS: é o que conta a estadia. Se o GPS falhar ou disser que está longe, a tela mostra o
 * motivo e deixa seguir sem marcar; nunca segue sozinha, porque o botão seguinte inicia a viagem.
 */
function useChegada(freteId: string, aoMudar: () => void) {
  const [marcando, setMarcando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [pulou, setPulou] = useState(false)

  async function marcar() {
    setMarcando(true)
    setErro(null)
    try {
      const aqui = await posicaoAtual()
      await api('POST', `/api/fretes/${freteId}/chegada`, { latitude: aqui.lat, longitude: aqui.lng })
      aoMudar()
    } catch (falha) {
      setErro(comoProblema(falha).detail)
      setMarcando(false)
    }
  }
  return { marcando, erro, pulou, marcar, pular: () => setPulou(true) }
}

/** Carreguei, iniciar viagem: o frete passa a em trânsito. */
function useInicio(freteId: string, aoMudar: () => void) {
  const [iniciando, setIniciando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function iniciar() {
    setIniciando(true)
    setErro(null)
    try {
      await api('POST', `/api/fretes/${freteId}/inicio`)
      aoMudar()
    } catch (e) {
      setErro(comoProblema(e).detail)
      setIniciando(false)
    }
  }
  return { iniciando, erro, iniciar }
}

/** Desistir de um frete fechado: o motivo vai para a API e a tela troca pelo aviso de cancelado. */
function useDesistencia(freteId: string, pago: boolean) {
  const [desistindo, setDesistindo] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [desistiu, setDesistiu] = useState<{ pix: boolean } | null>(null)

  async function desistir(motivo: string) {
    setCancelando(true)
    setErro(null)
    try {
      await api('POST', `/api/fretes/${freteId}/cancelamento`, { motivo })
      setDesistindo(false)
      setDesistiu({ pix: pago })
    } catch (e) {
      setErro(comoProblema(e).detail)
    } finally {
      setCancelando(false)
    }
  }
  return { desistindo, setDesistindo, cancelando, erro, desistiu, desistir }
}

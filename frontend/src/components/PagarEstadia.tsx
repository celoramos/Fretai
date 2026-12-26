import { useEffect, useState } from 'react'
import { api, comoProblema } from '../api/cliente'
import { buscarEstadia, caminhoDaEstadia } from '../api/estadia'
import type { CobrancaEstadia, Frete, Problema } from '../api/tipos'
import { useRecurso } from '../api/useRecurso'
import { estadiaDevida } from '../cobrancaDaEstadia'
import { diaMes, reaisCentavos } from '../formato'
import { PixPendente } from './PixPendente'
import { Aviso, ErroCarga } from './ui'

const CONSULTA_MS = 4000

/** Para quem contratou, depois da entrega: gerar o Pix do tempo parado, pagar e ver quando chegou ao motorista. */
export function PagarEstadia({ frete }: { frete: Frete }) {
  const devida = estadiaDevida(frete)
  if (devida <= 0) return null
  return <Cobranca frete={frete} devida={devida} nome={frete.motorista?.nome.split(' ')[0] ?? 'o motorista'} />
}

function Cobranca({ frete, devida, nome }: { frete: Frete; devida: number; nome: string }) {
  const [estado, recarregar] = useRecurso(() => buscarEstadia(frete), [frete.id])
  const [atual, setAtual] = useState<CobrancaEstadia | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const cobranca = atual ?? (estado.fase === 'pronto' ? estado.dados : null)
  useAtePagar(cobranca, setAtual)

  async function gerar() {
    setEnviando(true)
    setProblema(null)
    try {
      setAtual(await api<CobrancaEstadia>('POST', caminhoDaEstadia(frete.id)))
    } catch (e) {
      // Gerada em outra aba ou por outra pessoa da empresa: mostra a que já existe. Sem nenhuma, mostra o erro.
      const existente = await buscarEstadia(frete).catch(() => null)
      if (existente) setAtual(existente)
      else setProblema(comoProblema(e))
    } finally {
      setEnviando(false)
    }
  }

  if (estado.fase === 'erro' && !cobranca) return <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />
  if (estado.fase === 'carregando' && !cobranca) return null
  return (
    <div className="estadia-pagar" aria-live="polite">
      <p className="estadia-pagar__frase">{frase(cobranca, devida, nome)}</p>
      {!cobranca && (
        <>
          {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
          <button type="button" className="botao botao--primario estadia-pagar__botao" onClick={gerar} disabled={enviando}>{enviando ? 'Gerando…' : 'Gerar Pix da estadia'}</button>
        </>
      )}
      {cobranca?.status === 'PENDENTE' && <PixPendente pix={cobranca} nome="Pix da estadia" />}
    </div>
  )
}

function frase(c: CobrancaEstadia | null, devida: number, nome: string) {
  const valor = `R$\u00a0${reaisCentavos(c?.valor ?? devida)}`
  if (c?.status === 'LIBERADO') return `Estadia de ${valor} paga. O valor foi para ${nome}${c.repassadoEm ? ` em ${diaMes(c.repassadoEm)}` : ''}.`
  if (c?.status === 'RETIDO') return `Estadia de ${valor} paga. O valor está a caminho de ${nome}.`
  return `${valor} de estadia a pagar. É um Pix separado do frete, e o valor inteiro vai para ${nome}.`
}

/** O banco confirma por webhook: até o valor chegar ao motorista, a tela pergunta ao Fretaí a cada 4 s. */
function useAtePagar(cobranca: CobrancaEstadia | null, setAtual: (c: CobrancaEstadia) => void) {
  const freteId = cobranca && cobranca.status !== 'LIBERADO' ? cobranca.freteId : null
  useEffect(() => {
    if (!freteId) return
    const t = setInterval(() => {
      api<CobrancaEstadia>('GET', caminhoDaEstadia(freteId)).then(setAtual).catch(() => undefined)
    }, CONSULTA_MS)
    return () => clearInterval(t)
  }, [freteId, setAtual])
}

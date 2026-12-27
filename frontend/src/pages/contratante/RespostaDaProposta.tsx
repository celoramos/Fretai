import { useState } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { Problema } from '../../api/tipos'
import { LinhaDaTaxa } from '../../components/LinhaDaTaxa'
import { Aviso } from '../../components/ui'
import { reais } from '../../formato'
import type { PropostaComparada } from '../../propostas'

type Fase = 'parado' | 'confirmar-recusa' | 'enviando'

/**
 * Aceitar ou recusar uma proposta. Quem ainda não pode fechar não tem o botão de aceitar: a API recusaria,
 * e a empresa ficaria com o erro na mão.
 */
export function RespostaDaProposta({ comparada: { proposta: p, podeFechar }, taxaPercentual, aoMudar }: {
  comparada: PropostaComparada; taxaPercentual: number | null; aoMudar: () => void
}) {
  const [fase, setFase] = useState<Fase>('parado')
  const [problema, setProblema] = useState<Problema | null>(null)

  async function responder(acao: 'aceite' | 'recusa') {
    setFase('enviando')
    setProblema(null)
    try {
      // O caminhão já veio na proposta do motorista; veiculoId só serve quando o motorista aceita contraproposta.
      await api('POST', `/api/propostas/${p.id}/${acao}`)
      aoMudar()
    } catch (e) {
      setProblema(comoProblema(e))
      setFase('parado')
    }
  }

  return (
    <div className="resposta" aria-live="polite">
      {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
      {fase === 'confirmar-recusa' ? (
        <>
          <p className="resposta__pergunta">Recusar a proposta de {p.motorista.nome.split(' ')[0]}? Não dá para desfazer.</p>
          <button type="button" className="botao botao--perigo" onClick={() => responder('recusa')}>Recusar</button>
          <button type="button" className="botao botao--fantasma" onClick={() => setFase('parado')}>Manter</button>
        </>
      ) : (
        <>
          {podeFechar && <LinhaDaTaxa valor={p.valor} percentual={taxaPercentual} className="resposta__taxa" />}
          {podeFechar ? (
            <button type="button" className="botao botao--primario" disabled={fase === 'enviando'} onClick={() => responder('aceite')}>
              {fase === 'enviando' ? 'Enviando…' : `Aceitar por R$\u00a0${reais(p.valor)}`}
            </button>
          ) : (
            <p className="resposta__falta"><strong>Falta a habilitação ANTT.</strong> Só o motorista completa. O botão de aceitar aparece aqui quando estiver em dia.</p>
          )}
          <button type="button" className="botao botao--fantasma" disabled={fase === 'enviando'} onClick={() => setFase('confirmar-recusa')}>Recusar</button>
        </>
      )}
    </div>
  )
}

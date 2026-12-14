import type { FormEvent, ReactNode, RefObject } from 'react'
import { Campo } from '../../components/ui'

/** A pergunta que abre no lugar dos botões antes de confirmar, com o foco nela para o leitor de tela. */
export function ConfirmacaoNaFila({ refPergunta, pergunta, rotulo, rotuloEnviando, ocupado, confirmando, confirmar, voltar }: {
  refPergunta: RefObject<HTMLParagraphElement | null>
  pergunta: ReactNode
  rotulo: string
  rotuloEnviando: string
  ocupado: boolean
  confirmando: boolean
  confirmar: () => void
  voltar: () => void
}) {
  return (
    <>
      <p ref={refPergunta} tabIndex={-1} className="fila__pergunta">
        {pergunta}
      </p>
      <div className="fila__acoes">
        <button type="button" className="botao botao--primario" disabled={ocupado} onClick={confirmar}>
          {confirmando ? rotuloEnviando : rotulo}
        </button>
        <button type="button" className="botao botao--fantasma" disabled={confirmando} onClick={voltar}>Voltar</button>
      </div>
    </>
  )
}

/** O motivo da recusa, que o motorista lê depois; abre no lugar dos botões. */
export function RecusaNaFila({ idMotivo, refMotivo, motivo, mudarMotivo, erro, ajuda, exemplo, rotulo, ocupado, recusando, recusar, voltar }: {
  idMotivo: string
  refMotivo: RefObject<HTMLTextAreaElement | null>
  motivo: string
  mudarMotivo: (motivo: string) => void
  erro?: string
  ajuda: string
  exemplo: string
  rotulo: string
  ocupado: boolean
  recusando: boolean
  recusar: (e: FormEvent) => void
  voltar: () => void
}) {
  return (
    <form className="fila__recusa" onSubmit={recusar} noValidate>
      <Campo id={idMotivo} rotulo="Por que recusar" erro={erro} ajuda={ajuda}>
        <textarea ref={refMotivo} id={idMotivo} className="campo__entrada campo__entrada--texto" rows={2} maxLength={300}
          placeholder={exemplo} value={motivo} onChange={(e) => mudarMotivo(e.target.value)}
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? `${idMotivo}-erro` : `${idMotivo}-ajuda`} />
      </Campo>
      <div className="fila__acoes">
        <button type="submit" className="botao botao--perigo" disabled={ocupado}>{recusando ? 'Recusando…' : rotulo}</button>
        <button type="button" className="botao botao--fantasma" disabled={recusando} onClick={voltar}>Voltar</button>
      </div>
    </form>
  )
}

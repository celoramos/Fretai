import { useState } from 'react'
import { api, comoProblema } from '../api/cliente'
import type { Empresa, Problema } from '../api/tipos'
import { Aviso } from './ui'

/** Empresa nova só publica depois que um administrador confere o cadastro. Com o cadastro aprovado, nada aparece. */
export function CadastroEmAnalise({ empresa, aoMudar }: { empresa: Empresa; aoMudar: (nova: Empresa) => void }) {
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)

  async function pedirOutra() {
    setEnviando(true)
    setProblema(null)
    try {
      aoMudar(await api<Empresa>('POST', `/api/empresas/${empresa.id}/analise`))
    } catch (falha) {
      setProblema(comoProblema(falha))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div aria-live="polite">
      {empresa.situacao === 'EM_ANALISE' && (
        <Aviso tom="info" titulo="Cadastro em análise">
          Estamos conferindo se o CNPJ é mesmo da sua empresa. Avisamos no WhatsApp quando você puder publicar fretes.
        </Aviso>
      )}
      {empresa.situacao === 'RECUSADA' && (
        <Aviso tom="alerta" titulo="Cadastro não aprovado"
          acao={<button type="button" className="botao botao--secundario" disabled={enviando} onClick={pedirOutra}>{enviando ? 'Pedindo…' : 'Pedir outra análise'}</button>}>
          Motivo: {empresa.motivoRecusa} Enquanto isso, a empresa não publica fretes.
        </Aviso>
      )}
      {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
    </div>
  )
}

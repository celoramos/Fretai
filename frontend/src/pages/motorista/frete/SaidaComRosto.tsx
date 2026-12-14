import { useState } from 'react'
import { api, comoProblema } from '../../../api/cliente'
import type { ConferenciaSaida } from '../../../api/tipos'
import { CameraSelfie } from '../../../components/CameraSelfie'
import { FecharFolha, Folha } from '../../../components/Folha'

/*
 * Frete em que o contratante pediu o rosto na saída: "Carreguei" abre a selfie, e a viagem só começa se ela
 * bater. Não bateu: tenta de novo, ou o contratante, que está no pátio, confere a CNH e libera.
 */
export function SaidaComRosto({ freteId, nome, aoMudar }: { freteId: string; nome: string; aoMudar: () => void }) {
  const [aberta, setAberta] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [falha, setFalha] = useState<string | null>(null)
  const [esgotou, setEsgotou] = useState(false)
  const liberar = `peça para ${nome} liberar a saída.`

  async function conferir(quadros: Blob[]) {
    setEnviando(true)
    setFalha(null)
    try {
      const dados = new FormData()
      quadros.forEach((q, i) => dados.append('quadros', q, `quadro-${i + 1}.jpg`))
      const c = await api<ConferenciaSaida>('POST', `/api/fretes/${freteId}/conferencia-facial`, dados)
      if (c.aprovada) {
        await api('POST', `/api/fretes/${freteId}/inicio`)
        setAberta(false)
        aoMudar()
        return
      }
      if (c.tentativasRestantes === 0) {
        setEsgotou(true)
        setAberta(false)
        setFalha(`Acabaram as tentativas. Agora ${liberar}`)
      } else {
        setFalha(c.falhaTecnica ? `A conferência está fora do ar. Tente de novo ou ${liberar}` : `Não bateu. Tente de novo ou ${liberar}`)
      }
    } catch (e) {
      setFalha(comoProblema(e).detail)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <p className="frete-c__texto--menor">{nome} pediu a conferência do rosto na saída: uma selfie antes de iniciar a viagem.</p>
      <div aria-live="polite">{falha && !aberta && <p className="frete-m__estado frete-m__estado--alerta">{falha}</p>}</div>
      {!esgotou && (
        <button type="button" className="botao botao--primario botao--largo" onClick={() => { setFalha(null); setAberta(true) }}>Carreguei, iniciar viagem</button>
      )}
      <Folha aberta={aberta} rotulo="Selfie da saída" aoFechar={() => setAberta(false)}>
        {/* Só com a folha aberta: fechada, a câmera desliga junto. */}
        {aberta && (
          <>
            <header className="folha__topo">
              <h2 className="folha__titulo">Selfie da saída</h2>
              <FecharFolha aoFechar={() => setAberta(false)} />
            </header>
            <div aria-live="polite">{falha && <p className="frete-m__estado frete-m__estado--alerta">{falha}</p>}</div>
            <CameraSelfie onPronto={conferir} onCancelar={() => setAberta(false)} enviando={enviando} rotuloAcao="Tirar selfie e iniciar" />
          </>
        )}
      </Folha>
    </>
  )
}

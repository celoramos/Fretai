import { useState } from 'react'
import { api, comoProblema } from '../api/cliente'
import type { Frete, SituacaoSaida } from '../api/tipos'
import { useRecurso } from '../api/useRecurso'
import { abrirLinkTemporario } from '../documento'
import { Aviso } from './ui'

/*
 * O contratante no pátio, nos fretes em que pediu o rosto na saída. A selfie do motorista não bateu (ou o
 * serviço caiu): ele abre a CNH, compara com a pessoa na frente dele e libera. Liberar já inicia a viagem e
 * fica na trilha com o nome de quem liberou. Sem nada a fazer, o componente não aparece.
 */
export function LiberarSaida({ frete, aoMudar, className }: { frete: Frete; aoMudar: () => void; className: string }) {
  const [situacao] = useRecurso(() => api<SituacaoSaida>('GET', `/api/fretes/${frete.id}/conferencia-facial`), [frete.id, frete.status])
  const [conferi, setConferi] = useState(false)
  const [liberando, setLiberando] = useState(false)
  const [abrindoCnh, setAbrindoCnh] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  if (!frete.exigirRostoNaSaida || !frete.motorista || situacao.fase !== 'pronto') return null
  const s = situacao.dados
  const nome = frete.motorista.nome.split(' ')[0]
  const motoristaId = frete.motorista.id

  if (s.conferida) return <p className="frete-m__estado frete-m__estado--garantido">Rosto conferido na saída</p>
  if (frete.status !== 'ACEITO') return null
  if (!s.falhou) return <p className="frete-c__texto--menor">Na saída, {nome} tira uma selfie antes de iniciar a viagem.</p>

  async function verCnh() {
    setAbrindoCnh(true)
    setErro(null)
    try {
      await abrirLinkTemporario(`/api/motoristas/${motoristaId}/identidade/cnh/link`)
    } catch (falha) {
      setErro(comoProblema(falha).detail)
    } finally {
      setAbrindoCnh(false)
    }
  }

  async function liberar() {
    setLiberando(true)
    setErro(null)
    try {
      await api('POST', `/api/fretes/${frete.id}/saida/liberacao`)
      aoMudar()
    } catch (falha) {
      setErro(comoProblema(falha).detail)
      setLiberando(false)
    }
  }

  return (
    <section className={`liberar ${className}`} aria-labelledby="t-liberar">
      <h2 id="t-liberar">A conferência do rosto de {nome} não bateu.</h2>
      <p className="frete-c__texto--menor">Se {nome} está aí, compare o rosto com a foto da CNH. Sendo a mesma pessoa, libere a saída.</p>
      <button type="button" className="botao botao--secundario" onClick={verCnh} disabled={abrindoCnh}>{abrindoCnh ? 'Abrindo…' : 'Ver CNH'}</button>
      <label className="opcao">
        <input type="checkbox" checked={conferi} onChange={(e) => setConferi(e.target.checked)} />
        <span className="opcao__texto"><strong>Conferi o motorista pessoalmente com a CNH</strong></span>
      </label>
      <div aria-live="polite">{erro && <Aviso tom="perigo" titulo="Não deu certo.">{erro}</Aviso>}</div>
      <button type="button" className="botao botao--primario" onClick={liberar} disabled={!conferi || liberando}>
        {liberando ? 'Liberando…' : 'Liberar saída'}
      </button>
    </section>
  )
}

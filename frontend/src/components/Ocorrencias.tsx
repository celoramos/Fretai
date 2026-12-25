import { type FormEvent, useId, useState } from 'react'
import { api, comoProblema } from '../api/cliente'
import type { Frete, Ocorrencia, Problema, TipoOcorrencia } from '../api/tipos'
import { useRecurso } from '../api/useRecurso'
import { dataHora } from '../formato'
import { posicaoAtual } from '../geo'
import { Aviso, Campo } from './ui'

const TIPOS: { valor: TipoOcorrencia; rotulo: string }[] = [
  { valor: 'QUEBRA', rotulo: 'Quebra do veículo' },
  { valor: 'ACIDENTE', rotulo: 'Acidente' },
  { valor: 'ROUBO', rotulo: 'Roubo ou furto' },
  { valor: 'DIVERGENCIA_NA_ENTREGA', rotulo: 'Divergência na entrega' },
  { valor: 'OUTRO', rotulo: 'Outro problema' },
]
const ABERTAS_EM = ['ACEITO', 'EM_TRANSITO', 'ENTREGUE']

/*
 * Problema na estrada: quem está no frete avisa o suporte, e o saldo do motorista fica guardado até a solução.
 * Uma aberta por vez; as resolvidas ficam embaixo, com o que o suporte decidiu.
 */
export function Ocorrencias({ frete, souMotorista, className = 'cartao bloco' }: { frete: Frete; souMotorista: boolean; className?: string }) {
  const [estado, recarregar] = useRecurso(() => api<Ocorrencia[]>('GET', `/api/fretes/${frete.id}/ocorrencias`), [frete.id])
  const [relatando, setRelatando] = useState(false)
  const lista = estado.fase === 'pronto' ? estado.dados : []
  const aberta = lista.find((o) => !o.resolvidaEm)
  const podeAbrir = estado.fase === 'pronto' && !aberta && ABERTAS_EM.includes(frete.status)
  if (!podeAbrir && lista.length === 0) return null

  return (
    <section className={`${className} ocorrencias`} aria-labelledby="ocorrencias-titulo">
      <h2 id="ocorrencias-titulo" className="bloco__titulo">Problema na estrada</h2>
      {aberta && (
        <Aviso tom="alerta" titulo={`${aberta.rotulo}: o suporte está cuidando`}>
          Aberta em {dataHora(aberta.abertaEm)}. O saldo do motorista fica guardado até a solução, e os dois lados recebem a resposta no WhatsApp.
        </Aviso>
      )}
      {podeAbrir && !relatando && (
        <button type="button" className="botao botao--secundario botao--largo" onClick={() => setRelatando(true)}>Relatar um problema</button>
      )}
      {podeAbrir && relatando && (
        <NovaOcorrencia frete={frete} souMotorista={souMotorista} aoCancelar={() => setRelatando(false)}
          aoAbrir={() => { setRelatando(false); recarregar() }} />
      )}
      {lista.filter((o) => o.resolvidaEm).map((o) => (
        <p key={o.id} className="ocorrencias__resolvida">
          <strong>{o.rotulo}</strong>, resolvida em {dataHora(o.resolvidaEm ?? '')}: {o.resolucao}
        </p>
      ))}
    </section>
  )
}

function NovaOcorrencia({ frete, souMotorista, aoCancelar, aoAbrir }: {
  frete: Frete; souMotorista: boolean; aoCancelar: () => void; aoAbrir: () => void
}) {
  const id = useId()
  const [tipo, setTipo] = useState<TipoOcorrencia | null>(null)
  const [descricao, setDescricao] = useState('')
  const [comPosicao, setComPosicao] = useState(souMotorista)
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const erros = validar(tipo, descricao)
    if (erros) return setProblema({ title: '', detail: '', status: 400, erros })
    setEnviando(true)
    setProblema(null)
    try {
      const aqui = comPosicao ? await posicaoAtual().catch(() => null) : null
      await api('POST', `/api/fretes/${frete.id}/ocorrencias`, { tipo, descricao: descricao.trim(), latitude: aqui?.lat ?? null, longitude: aqui?.lng ?? null })
      aoAbrir()
    } catch (falha) {
      setProblema(comoProblema(falha))
      setEnviando(false)
    }
  }

  const erros = problema?.erros ?? {}
  return (
    <form className="ocorrencias__form" onSubmit={enviar} noValidate>
      <Tipos id={id} tipo={tipo} erro={erros.tipo} escolher={setTipo} />
      <Campo id={`${id}-descricao`} rotulo="Conte em poucas palavras" erro={erros.descricao} ajuda="Onde está a carga, se alguém se feriu, o que falta.">
        <textarea id={`${id}-descricao`} className="campo__entrada campo__entrada--texto" rows={3} maxLength={1000} value={descricao}
          onChange={(e) => setDescricao(e.target.value)} aria-invalid={erros.descricao ? true : undefined} />
      </Campo>
      {souMotorista && (
        <label className="opcao">
          <input type="checkbox" checked={comPosicao} onChange={(e) => setComPosicao(e.target.checked)} />
          <span>Mandar minha localização para o suporte</span>
        </label>
      )}
      {problema && !problema.erros && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
      <div className="ocorrencias__fim">
        <button type="submit" className="botao botao--primario" disabled={enviando}>{enviando ? 'Avisando o suporte…' : 'Avisar o suporte'}</button>
        <button type="button" className="botao botao--fantasma" onClick={aoCancelar} disabled={enviando}>Cancelar</button>
      </div>
    </form>
  )
}

function Tipos({ id, tipo, erro, escolher }: { id: string; tipo: TipoOcorrencia | null; erro?: string; escolher: (t: TipoOcorrencia) => void }) {
  return (
    <fieldset className="ocorrencias__tipos" aria-describedby={erro ? `${id}-tipo-erro` : undefined}>
      <legend className="campo__rotulo">O que aconteceu</legend>
      {TIPOS.map((t) => (
        <label key={t.valor} className="opcao">
          <input type="radio" name={`${id}-tipo`} checked={tipo === t.valor} onChange={() => escolher(t.valor)} />
          <span>{t.rotulo}</span>
        </label>
      ))}
      {erro && <p id={`${id}-tipo-erro`} className="campo__erro">{erro}</p>}
    </fieldset>
  )
}

function validar(tipo: TipoOcorrencia | null, descricao: string): Record<string, string> | null {
  const erros: Record<string, string> = {}
  if (!tipo) erros.tipo = 'Escolha o que aconteceu.'
  if (!descricao.trim()) erros.descricao = 'Conte o que houve, para o suporte já ligar sabendo.'
  return Object.keys(erros).length ? erros : null
}

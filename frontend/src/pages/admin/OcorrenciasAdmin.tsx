import { type FormEvent, useId, useState } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { Ocorrencia, Problema } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { Aviso, Campo, ErroCarga, Esqueleto, Vazio } from '../../components/ui'
import { dataHora } from '../../formato'
import { useTitulo } from '../../useTitulo'

const QUEM: Record<string, string> = { MOTORISTA: 'pelo motorista', EMPRESA: 'pela empresa', CLIENTE: 'pelo cliente' }

/*
 * A fila do suporte: problemas na estrada, do mais antigo para o mais novo, com o telefone dos dois lados para
 * ligar na hora. Enquanto a ocorrência está aberta, o saldo do motorista não sai; resolver libera o fluxo normal.
 */
export function OcorrenciasAdmin() {
  useTitulo('Ocorrências')
  const [estado, recarregar] = useRecurso(() => api<Ocorrencia[]>('GET', '/api/ocorrencias'), [])
  const [resolvidas, setResolvidas] = useState<string[]>([])
  const fila = estado.fase === 'pronto' ? estado.dados.filter((o) => !resolvidas.includes(o.id)) : []

  return (
    <div className="fila">
      <header className="fila__cabeca">
        <h1 className="titulo-pagina">Ocorrências</h1>
        <p className="detalhe">Quebra, acidente, roubo ou divergência na entrega, da mais antiga para a mais nova. Até a solução, o saldo do motorista fica guardado.</p>
      </header>
      <div className="perfil__estado" aria-live="polite">
        {resolvidas.length > 0 && <p className="perfil__ok">{resolvidas.length} resolvida(s) agora. Os dois lados receberam a solução no WhatsApp.</p>}
      </div>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <Esqueleto linhas={6} />}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && fila.length === 0 && (
        <Vazio titulo="Nenhuma ocorrência aberta.">Quando alguém relatar um problema num frete, ele entra aqui.</Vazio>
      )}
      {fila.length > 0 && (
        <ul className="fila__lista">
          {fila.map((o) => <ItemOcorrencia key={o.id} ocorrencia={o} aoResolver={() => setResolvidas((r) => [...r, o.id])} />)}
        </ul>
      )}
    </div>
  )
}

function ItemOcorrencia({ ocorrencia: o, aoResolver }: { ocorrencia: Ocorrencia; aoResolver: () => void }) {
  const id = useId()
  const [resolucao, setResolucao] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const c = o.contato

  async function resolver(e: FormEvent) {
    e.preventDefault()
    if (!resolucao.trim()) return setProblema({ title: '', detail: '', status: 400, erros: { resolucao: 'Escreva o que foi resolvido: os dois lados recebem este texto.' } })
    setEnviando(true)
    setProblema(null)
    try {
      await api('POST', `/api/ocorrencias/${o.id}/resolucao`, { resolucao: resolucao.trim() })
      aoResolver()
    } catch (falha) {
      setProblema(comoProblema(falha))
      setEnviando(false)
    }
  }

  const erroResolucao = problema?.erros?.resolucao
  return (
    <li className="cartao ocorrencia">
      <p className="ocorrencia__tipo">{o.rotulo}</p>
      <p className="ocorrencia__rota">{c ? `${c.coleta} → ${c.entrega}` : o.freteId}</p>
      <p className="detalhe">Aberta {QUEM[o.abertaPor] ?? `por ${o.abertaPor}`} em {dataHora(o.abertaEm)}</p>
      <blockquote className="ocorrencia__relato">{o.descricao}</blockquote>
      <Local ocorrencia={o} />
      {c && (
        <dl className="ocorrencia__contatos">
          <Pessoa papel="Motorista" nome={c.motorista} telefone={c.telefoneMotorista} />
          <Pessoa papel="Contratante" nome={c.contratante} telefone={c.telefoneContratante} />
        </dl>
      )}
      <form className="ocorrencia__form" onSubmit={resolver} noValidate>
        <Campo id={`${id}-res`} rotulo="Solução" erro={erroResolucao} ajuda="Vai no WhatsApp dos dois lados e fica na trilha do frete.">
          <textarea id={`${id}-res`} className="campo__entrada campo__entrada--texto" rows={3} maxLength={1000} value={resolucao}
            onChange={(e) => setResolucao(e.target.value)} aria-invalid={erroResolucao ? true : undefined} />
        </Campo>
        {problema && !problema.erros && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
        <button type="submit" className="botao botao--primario" disabled={enviando}>{enviando ? 'Resolvendo…' : 'Marcar como resolvida'}</button>
      </form>
    </li>
  )
}

function Local({ ocorrencia: o }: { ocorrencia: Ocorrencia }) {
  if (o.latitude == null || o.longitude == null) return null
  return <a className="link-acao" href={`https://www.google.com/maps?q=${o.latitude},${o.longitude}`} target="_blank" rel="noreferrer">Ver onde estava no mapa</a>
}

function Pessoa({ papel, nome, telefone }: { papel: string; nome: string | null; telefone: string | null }) {
  return (
    <>
      <dt>{papel}</dt>
      <dd>{nome ?? '—'} {telefone && <a className="link-acao" href={`tel:${telefone}`}>{telefone}</a>}</dd>
    </>
  )
}

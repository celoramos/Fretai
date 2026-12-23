import { type FormEvent, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, comoProblema } from '../../../api/cliente'
import type { Frete, Proposta, Veiculo } from '../../../api/tipos'
import { useRecurso } from '../../../api/useRecurso'
import { exigenciaDoFrete, porQueNaoLeva } from '../../../compatibilidade'
import { Aviso } from '../../../components/ui'
import { contratante, maiuscula, porKm, reais } from '../../../formato'
import type { Impedimento } from '../../../negociacao'
import { ehIdentidadeNecessaria } from '../../../rosto'
import { useSessao } from '../../../sessao'

const brl = (v: number) => `R$ ${reais(v)}`

/** A proposta enviada fica onde estavam os botões de negociar, com retirar. */
export function MinhaProposta({ proposta, frete, aoMudar }: { proposta: Proposta; frete: Frete; aoMudar: () => void }) {
  const [fase, setFase] = useState<'parado' | 'confirmar' | 'enviando'>('parado')
  const [erro, setErro] = useState<string | null>(null)
  const quem = contratante(frete).quem
  const oferta = frete.valorTotal ?? frete.valor

  async function retirar() {
    setFase('enviando')
    setErro(null)
    try {
      await api('POST', `/api/propostas/${proposta.id}/retirada`)
      aoMudar()
    } catch (e) {
      setErro(comoProblema(e).detail)
      setFase('parado')
    }
  }

  return (
    <div className="frete-m__painel">
      <p className="frete-m__estado frete-m__estado--info" role="status">Proposta enviada: {brl(proposta.valor)}. {maiuscula(quem)} decide.</p>
      {oferta != null && <p className="frete-c__texto--menor">Se outro motorista aceitar os {brl(oferta)} antes, o frete sai da lista.</p>}
      {erro && <Aviso tom="perigo" titulo="Não deu para retirar.">{erro}</Aviso>}
      {fase === 'confirmar' ? (
        <>
          <p>Retirar a proposta? {maiuscula(quem)} deixa de ver o seu valor.</p>
          <button type="button" className="botao botao--perigo botao--largo" onClick={retirar}>Retirar proposta</button>
          <button type="button" className="botao botao--fantasma botao--largo" onClick={() => setFase('parado')}>Manter</button>
        </>
      ) : (
        <button type="button" className="botao botao--secundario botao--largo" disabled={fase === 'enviando'} onClick={() => setFase('confirmar')}>
          {fase === 'enviando' ? 'Retirando…' : 'Retirar proposta'}
        </button>
      )}
    </div>
  )
}

/** O que falta para negociar (rosto, habilitação) no lugar dos botões, e não como erro depois do toque. */
export function Impedido({ impedimento }: { impedimento: Impedimento }) {
  return (
    <div className="frete-m__painel" role="status">
      <p className="frete-m__estado frete-m__estado--alerta">{impedimento.titulo}</p>
      <p className="frete-c__texto--menor">{impedimento.texto}</p>
      {impedimento.acao && <Link to={impedimento.para} className="botao botao--primario botao--largo">{impedimento.acao}</Link>}
    </div>
  )
}

/** Aceitar pelo valor ou propor outro. O aceite vai com o primeiro veículo que leva o frete. */
export function Negociar({ frete, aoMudar }: { frete: Frete; aoMudar: () => void }) {
  const { conta } = useSessao()
  const [veiculos] = useRecurso(() => api<Veiculo[]>('GET', `/api/motoristas/${conta?.usuarioId ?? ''}/veiculos`).catch(() => [] as Veiculo[]), [conta?.usuarioId])
  const [propondo, setPropondo] = useState(false)
  const valor = frete.valorTotal ?? frete.valor
  const [proposto, setProposto] = useState(valor != null ? String(valor) : '')
  const [adiantamento, setAdiantamento] = useState(40)
  const [enviando, setEnviando] = useState<'aceite' | 'proposta' | null>(null)
  const travado = useRef(false)
  const [falha, setFalha] = useState<string | null>(null)
  const [semRosto, setSemRosto] = useState(false)

  const lista = veiculos.fase === 'pronto' ? veiculos.dados : null
  const leva = lista?.find((v) => porQueNaoLeva(frete, v) == null) ?? null
  const { numero, valido } = lerProposto(proposto)

  async function executar(acao: 'aceite' | 'proposta', e?: FormEvent) {
    e?.preventDefault()
    if (travado.current) return
    travado.current = true
    setEnviando(acao)
    setFalha(null)
    setSemRosto(false)
    try {
      if (acao === 'aceite') await api('POST', `/api/fretes/${frete.id}/aceite`, { motoristaId: conta?.usuarioId, veiculoId: leva?.id ?? null })
      else await api('POST', `/api/fretes/${frete.id}/propostas`, { motoristaId: conta?.usuarioId, veiculoId: leva?.id ?? null, valor: numero, adiantamentoPercentual: adiantamento })
      aoMudar()
    } catch (erro) {
      setFalha(comoProblema(erro).detail)
      setSemRosto(ehIdentidadeNecessaria(erro))
      travado.current = false
      setEnviando(null)
    }
  }

  const semVeiculo = lista != null && !leva
  return (
    <div className="frete-m__painel">
      {semVeiculo && (
        <p className="frete-m__estado frete-m__estado--alerta">
          Cadastre um veículo: este frete precisa de {exigenciaDoFrete(frete).toLowerCase()}. <Link to="/motorista/perfil">Ir para o perfil</Link>
        </p>
      )}
      {propondo ? (
        <FormularioDaProposta frete={frete} proposto={proposto} setProposto={setProposto} numero={numero} valido={valido}
          adiantamento={adiantamento} setAdiantamento={setAdiantamento} falha={falha} semRosto={semRosto} semVeiculo={semVeiculo}
          enviando={enviando} enviar={(e) => executar('proposta', e)} voltar={() => setPropondo(false)} />
      ) : (
        <AceitarOuPropor frete={frete} valor={valor} falha={falha} semRosto={semRosto} semLista={lista == null} semVeiculo={semVeiculo}
          enviando={enviando} aceitar={() => executar('aceite')} propor={() => setPropondo(true)} />
      )}
    </div>
  )
}

/** O valor digitado na proposta, com milhar e vírgula como a pessoa escreve. */
function lerProposto(proposto: string) {
  const numero = Number(proposto.replace(/\./g, '').replace(',', '.'))
  return { numero, valido: Number.isFinite(numero) && numero > 0 }
}

type Enviando = 'aceite' | 'proposta' | null

/** Propor outro valor: o valor, o adiantamento (só para empresa) e o envio. O que foi digitado fica no painel. */
function FormularioDaProposta({ frete, proposto, setProposto, numero, valido, adiantamento, setAdiantamento, falha, semRosto, semVeiculo, enviando, enviar, voltar }: {
  frete: Frete; proposto: string; setProposto: (v: string) => void; numero: number; valido: boolean
  adiantamento: number; setAdiantamento: (v: number) => void; falha: string | null; semRosto: boolean; semVeiculo: boolean
  enviando: Enviando; enviar: (e: FormEvent) => Promise<void>; voltar: () => void
}) {
  return (
    <form className="frete-m__proposta" onSubmit={enviar} noValidate>
      <div className="campo">
        <label htmlFor="valor-proposta" className="campo__rotulo">Seu valor (R$)</label>
        <input id="valor-proposta" inputMode="decimal" className="campo__entrada campo__entrada--numero" value={proposto} onChange={(e) => setProposto(e.target.value)} autoFocus />
        <AjudaDoValor frete={frete} numero={numero} valido={valido} />
      </div>
      {!frete.cliente && <Adiantamento adiantamento={adiantamento} setAdiantamento={setAdiantamento} numero={numero} valido={valido} />}
      {falha && <FalhaNegociacao texto={falha} semRosto={semRosto} />}
      <button type="submit" className="botao botao--primario botao--largo" disabled={!valido || semVeiculo || enviando != null}>{enviando === 'proposta' ? 'Enviando…' : 'Enviar proposta'}</button>
      <button type="button" className="botao botao--fantasma botao--largo" onClick={voltar}>Voltar</button>
    </form>
  )
}

/** O valor por km e a posição frente ao piso ANTT, enquanto a pessoa digita. */
function AjudaDoValor({ frete, numero, valido }: { frete: Frete; numero: number; valido: boolean }) {
  if (!valido || !frete.distanciaKm) return null
  return (
    <p className="campo__ajuda">
      R$&nbsp;{porKm(numero, frete.distanciaKm)}/km
      {frete.preco?.pisoMinimo ? (numero < frete.preco.pisoMinimo ? `, abaixo do piso ANTT (R$ ${reais(frete.preco.pisoMinimo)})` : ', acima do piso ANTT') : ''}
    </p>
  )
}

function Adiantamento({ adiantamento, setAdiantamento, numero, valido }: { adiantamento: number; setAdiantamento: (v: number) => void; numero: number; valido: boolean }) {
  return (
    <div className="campo">
      <label htmlFor="adiantamento" className="campo__rotulo">Adiantamento na saída: {adiantamento}%</label>
      <input id="adiantamento" type="range" min={0} max={100} step={10} value={adiantamento} onChange={(e) => setAdiantamento(Number(e.target.value))} className="faixa-deslizante" />
      {valido && (
        <p className="campo__ajuda campo__ajuda--numeros">
          R$&nbsp;{reais((numero * adiantamento) / 100)} na saída e R$&nbsp;{reais(numero - (numero * adiantamento) / 100)} na entrega
        </p>
      )}
    </div>
  )
}

function AceitarOuPropor({ frete, valor, falha, semRosto, semLista, semVeiculo, enviando, aceitar, propor }: {
  frete: Frete; valor: number | null; falha: string | null; semRosto: boolean; semLista: boolean; semVeiculo: boolean
  enviando: Enviando; aceitar: () => void; propor: () => void
}) {
  return (
    <>
      {falha && <FalhaNegociacao texto={falha} semRosto={semRosto} />}
      {valor != null && !frete.valorACombinar && (
        <button type="button" className="botao botao--primario botao--largo" disabled={semLista || semVeiculo || enviando != null} onClick={aceitar}>
          {enviando === 'aceite' ? 'Aceitando…' : `Aceitar por ${brl(valor)}`}
        </button>
      )}
      <button type="button" className="botao botao--secundario botao--largo" onClick={propor}>Propor outro valor</button>
    </>
  )
}

/** Sem rosto conferido a API recusa a proposta: em vez de só o erro, o caminho para resolver. */
function FalhaNegociacao({ texto, semRosto }: { texto: string; semRosto: boolean }) {
  if (!semRosto) return <Aviso tom="perigo" titulo="Não deu certo.">{texto}</Aviso>
  return (
    <Aviso tom="alerta" titulo="Seu rosto ainda não foi conferido." acao={<Link to="/motorista/perfil#rosto" className="botao botao--primario">Ver no Perfil</Link>}>
      {texto}
    </Aviso>
  )
}

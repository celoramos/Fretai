import { type FormEvent, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, comoProblema } from '../../../api/cliente'
import type { Frete, Proposta, Veiculo } from '../../../api/tipos'
import { useRecurso } from '../../../api/useRecurso'
import { exigenciaDoFrete, porQueNaoLeva } from '../../../compatibilidade'
import { FecharFolha, Folha } from '../../../components/Folha'
import { Aviso } from '../../../components/ui'
import { contratante, maiuscula, porKm, reais } from '../../../formato'
import { ehIdentidadeNecessaria } from '../../../rosto'
import { useSessao } from '../../../sessao'
import { Falha, Painel } from './Acoes'

const brl = (v: number) => `R$ ${reais(v)}`
/** O adiantamento em um toque: do comum no frete de lotação (70 e 80) ao de quem está começando com a empresa. */
const ADIANTAMENTOS = [0, 30, 40, 50, 70, 80]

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

  if (fase === 'confirmar') {
    return (
      <Painel ajuda={`${maiuscula(quem)} deixa de ver o seu valor.`}>
        <div className="frete-m__par">
          <button type="button" className="botao botao--perigo" onClick={retirar}>Retirar proposta</button>
          <button type="button" className="botao botao--secundario" onClick={() => setFase('parado')}>Manter</button>
        </div>
      </Painel>
    )
  }
  return (
    <Painel ajuda={!erro && oferta != null && `Se outro motorista aceitar os ${brl(oferta)} antes, o frete sai da lista.`}>
      <button type="button" className="botao botao--secundario botao--largo" disabled={fase === 'enviando'} onClick={() => setFase('confirmar')}>
        {fase === 'enviando' ? 'Retirando…' : 'Retirar proposta'}
      </button>
      {erro && <Falha>{erro}</Falha>}
    </Painel>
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

  if (lista != null && !leva) {
    return (
      <Painel ajuda={`Nenhum veículo seu leva este frete. Ele pede: ${exigenciaDoFrete(frete).toLowerCase()}.`}>
        <Link to="/motorista/perfil" className="botao botao--primario botao--largo">Cadastrar veículo</Link>
      </Painel>
    )
  }
  const abrir = (aberta: boolean) => { setPropondo(aberta); setFalha(null) }
  return (
    <>
      <AceitarOuPropor frete={frete} valor={valor} falha={propondo ? null : falha} semRosto={semRosto} semLista={lista == null}
        enviando={enviando} aceitar={() => executar('aceite')} propor={() => abrir(true)} />
      <Folha aberta={propondo} rotulo="Propor outro valor" aoFechar={() => abrir(false)}>
        {propondo && (
          <FormularioDaProposta frete={frete} proposto={proposto} setProposto={setProposto} numero={numero} valido={valido}
            adiantamento={adiantamento} setAdiantamento={setAdiantamento} falha={falha} semRosto={semRosto}
            enviando={enviando} enviar={(e) => executar('proposta', e)} fechar={() => abrir(false)} />
        )}
      </Folha>
    </>
  )
}

/** O valor digitado na proposta, com milhar e vírgula como a pessoa escreve. */
function lerProposto(proposto: string) {
  const numero = Number(proposto.replace(/\./g, '').replace(',', '.'))
  return { numero, valido: Number.isFinite(numero) && numero > 0 }
}

type Enviando = 'aceite' | 'proposta' | null

/** Propor outro valor: o valor, o adiantamento (só para empresa) e o envio. Fechar a folha não perde o que foi digitado. */
function FormularioDaProposta({ frete, proposto, setProposto, numero, valido, adiantamento, setAdiantamento, falha, semRosto, enviando, enviar, fechar }: {
  frete: Frete; proposto: string; setProposto: (v: string) => void; numero: number; valido: boolean
  adiantamento: number; setAdiantamento: (v: number) => void; falha: string | null; semRosto: boolean
  enviando: Enviando; enviar: (e: FormEvent) => Promise<void>; fechar: () => void
}) {
  return (
    <form className="folha__form" onSubmit={enviar} noValidate>
      <header className="folha__topo">
        <h2 className="folha__titulo">Sua proposta</h2>
        <FecharFolha aoFechar={fechar} />
      </header>
      <div className="campo">
        <label htmlFor="valor-proposta" className="campo__rotulo">Seu valor (R$)</label>
        <input id="valor-proposta" inputMode="decimal" className="campo__entrada campo__entrada--numero" value={proposto} onChange={(e) => setProposto(e.target.value)} />
        <AjudaDoValor frete={frete} numero={numero} valido={valido} />
      </div>
      {!frete.cliente && <Adiantamento adiantamento={adiantamento} setAdiantamento={setAdiantamento} numero={numero} valido={valido} />}
      {falha && <FalhaNegociacao texto={falha} semRosto={semRosto} />}
      <button type="submit" className="botao botao--primario botao--largo" disabled={!valido || enviando != null}>{enviando === 'proposta' ? 'Enviando…' : 'Enviar proposta'}</button>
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
    <fieldset className="campo frete-m__adiantamento">
      <legend className="campo__rotulo">Quanto na saída</legend>
      <div className="frete-m__partes">
        {ADIANTAMENTOS.map((v) => (
          <label key={v} className="escolha">
            <input type="radio" name="adiantamento" className="escolha__caixa" value={v} checked={v === adiantamento} onChange={() => setAdiantamento(v)} />
            {v}%
          </label>
        ))}
      </div>
      {valido && (
        <p className="campo__ajuda campo__ajuda--numeros" aria-live="polite">
          R$&nbsp;{reais((numero * adiantamento) / 100)} na saída e R$&nbsp;{reais(numero - (numero * adiantamento) / 100)} na entrega
        </p>
      )}
    </fieldset>
  )
}

function AceitarOuPropor({ frete, valor, falha, semRosto, semLista, enviando, aceitar, propor }: {
  frete: Frete; valor: number | null; falha: string | null; semRosto: boolean; semLista: boolean
  enviando: Enviando; aceitar: () => void; propor: () => void
}) {
  if (valor == null || frete.valorACombinar) {
    return <Painel ajuda="Este frete é a combinar: diga por quanto você faz."><button type="button" className="botao botao--primario botao--largo" aria-haspopup="dialog" onClick={propor}>Propor um valor</button></Painel>
  }
  return (
    <Painel ajuda={!falha && 'Aceitar fecha na hora. Você só sai depois que o Pix cair.'}>
      {falha && <FalhaNegociacao texto={falha} semRosto={semRosto} />}
      <div className="frete-m__par">
        <button type="button" className="botao botao--primario" disabled={semLista || enviando != null} onClick={aceitar}>
          {enviando === 'aceite' ? 'Aceitando…' : `Aceitar por ${brl(valor)}`}
        </button>
        <button type="button" className="botao botao--secundario" aria-haspopup="dialog" aria-label="Propor outro valor" onClick={propor}>Propor outro</button>
      </div>
    </Painel>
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

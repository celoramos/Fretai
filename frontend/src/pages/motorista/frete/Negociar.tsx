import { type FormEvent, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, comoProblema } from '../../../api/cliente'
import type { Frete, Proposta, Veiculo } from '../../../api/tipos'
import { useRecurso } from '../../../api/useRecurso'
import { exigenciaDoFrete, porQueNaoLeva } from '../../../compatibilidade'
import { Aviso } from '../../../components/ui'
import { contratante, maiuscula, porKm, reais } from '../../../formato'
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

/** Aceitar pelo valor ou propor outro. O aceite vai com o primeiro veículo que leva o frete. */
export function Negociar({ frete, aoMudar }: { frete: Frete; aoMudar: () => void }) {
  const { tokens } = useSessao()
  const [veiculos] = useRecurso(() => api<Veiculo[]>('GET', `/api/motoristas/${tokens?.usuarioId ?? ''}/veiculos`).catch(() => [] as Veiculo[]), [tokens?.usuarioId])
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
  const numero = Number(proposto.replace(/\./g, '').replace(',', '.'))
  const valido = Number.isFinite(numero) && numero > 0

  async function executar(acao: 'aceite' | 'proposta', e?: FormEvent) {
    e?.preventDefault()
    if (travado.current) return
    travado.current = true
    setEnviando(acao)
    setFalha(null)
    setSemRosto(false)
    try {
      if (acao === 'aceite') await api('POST', `/api/fretes/${frete.id}/aceite`, { motoristaId: tokens?.usuarioId, veiculoId: leva?.id ?? null })
      else await api('POST', `/api/fretes/${frete.id}/propostas`, { motoristaId: tokens?.usuarioId, veiculoId: leva?.id ?? null, valor: numero, adiantamentoPercentual: adiantamento })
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
        <form className="frete-m__proposta" onSubmit={(e) => executar('proposta', e)} noValidate>
          <div className="campo">
            <label htmlFor="valor-proposta" className="campo__rotulo">Seu valor (R$)</label>
            <input id="valor-proposta" inputMode="decimal" className="campo__entrada campo__entrada--numero" value={proposto} onChange={(e) => setProposto(e.target.value)} autoFocus />
            {valido && frete.distanciaKm ? (
              <p className="campo__ajuda">
                R$&nbsp;{porKm(numero, frete.distanciaKm)}/km
                {frete.preco?.pisoMinimo ? (numero < frete.preco.pisoMinimo ? `, abaixo do piso ANTT (R$ ${reais(frete.preco.pisoMinimo)})` : ', acima do piso ANTT') : ''}
              </p>
            ) : null}
          </div>
          {!frete.cliente && (
            <div className="campo">
              <label htmlFor="adiantamento" className="campo__rotulo">Adiantamento na saída: {adiantamento}%</label>
              <input id="adiantamento" type="range" min={0} max={100} step={10} value={adiantamento} onChange={(e) => setAdiantamento(Number(e.target.value))} className="faixa-deslizante" />
              {valido && (
                <p className="campo__ajuda campo__ajuda--numeros">
                  R$&nbsp;{reais((numero * adiantamento) / 100)} na saída e R$&nbsp;{reais(numero - (numero * adiantamento) / 100)} na entrega
                </p>
              )}
            </div>
          )}
          {falha && <FalhaNegociacao texto={falha} semRosto={semRosto} />}
          <button type="submit" className="botao botao--primario botao--largo" disabled={!valido || semVeiculo || enviando != null}>{enviando === 'proposta' ? 'Enviando…' : 'Enviar proposta'}</button>
          <button type="button" className="botao botao--fantasma botao--largo" onClick={() => setPropondo(false)}>Voltar</button>
        </form>
      ) : (
        <>
          {falha && <FalhaNegociacao texto={falha} semRosto={semRosto} />}
          {valor != null && !frete.valorACombinar && (
            <button type="button" className="botao botao--primario botao--largo" disabled={lista == null || semVeiculo || enviando != null} onClick={() => executar('aceite')}>
              {enviando === 'aceite' ? 'Aceitando…' : `Aceitar por ${brl(valor)}`}
            </button>
          )}
          <button type="button" className="botao botao--secundario botao--largo" onClick={() => setPropondo(true)}>Propor outro valor</button>
        </>
      )}
    </div>
  )
}

/** Sem rosto conferido a API recusa a proposta: em vez de só o erro, o caminho para resolver. */
function FalhaNegociacao({ texto, semRosto }: { texto: string; semRosto: boolean }) {
  if (!semRosto) return <Aviso tom="perigo" titulo="Não deu certo.">{texto}</Aviso>
  return (
    <Aviso tom="alerta" titulo="Falta conferir seu rosto." acao={<Link to="/motorista/perfil#rosto" className="botao botao--primario">Conferir meu rosto</Link>}>
      {texto}
    </Aviso>
  )
}

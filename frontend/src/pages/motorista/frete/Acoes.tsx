import { type ReactNode, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, comoProblema } from '../../../api/cliente'
import type { EventoFrete, Frete, Pagamento } from '../../../api/tipos'
import { CancelarComMotivo } from '../../../components/CancelarComMotivo'
import { Aviso } from '../../../components/ui'
import { dataHora, diaMes, horaMinuto, reais, reaisCentavos } from '../../../formato'
import { recebimentos } from '../../../recebimentos'
import { pixGarantido } from '../../../situacao'
import { Impedido, MinhaProposta, Negociar } from './Negociar'
import { Chegada } from './Chegada'
import { SaidaComRosto } from './SaidaComRosto'
import { type Dados, nomeCurto, talvez } from './dados'

const MOTIVOS = ['Problema com o veículo', 'Não vou conseguir no dia', 'A carga é diferente do anunciado']
const CONSULTA_PIX_MS = 4000
const brl = (v: number) => `R$ ${reais(v)}`

/** O que fazer agora, pela fase do frete: negociar, esperar o Pix, sair, entregar ou ver o que caiu. */
export function Acoes({ dados, meu, aberto, aoMudar }: { dados: Dados; meu: boolean; aberto: boolean; aoMudar: () => void }) {
  const { frete, eventos } = dados
  const [pagamento, setPagamento] = useState(dados.pagamento)
  const pago = pixGarantido(pagamento)
  const desistencia = useDesistencia(frete.id, pago)
  const { desistiu } = desistencia
  const inicio = useInicio(frete.id, aoMudar)
  const nome = nomeCurto(frete)

  // Fechado e sem Pix: a tela pergunta ao Fretaí a cada 4 s, só enquanto está aberta.
  const esperandoPix = esperaPix(meu, frete, pago)
  useEffect(() => {
    if (!esperandoPix) return
    const t = setInterval(() => talvez(api<Pagamento>('GET', `/api/fretes/${frete.id}/pagamento`)).then((p) => p && setPagamento(p)).catch(() => undefined), CONSULTA_PIX_MS)
    return () => clearInterval(t)
  }, [esperandoPix, frete.id])

  if (desistiu) {
    return (
      <div className="frete-m__painel" role="status">
        <p className="frete-m__estado frete-m__estado--perigo">Frete cancelado. Avisamos {nome}{desistiu.pix ? ', e o Pix volta para quem pagou.' : '.'}</p>
        <Link to="/motorista" className="botao botao--primario botao--largo">Ver outros fretes</Link>
      </div>
    )
  }

  if (aberto && !meu) return <Aberto dados={dados} aoMudar={aoMudar} />
  // Daqui para baixo o frete saiu da vitrine. Quem abre um frete cancelado, ou fechado com outro motorista
  // (por um link antigo ou pela lista de Concluídos), tem de ler o que aconteceu, e não uma tela sem botão.
  if (frete.status === 'CANCELADO') return <Cancelado frete={frete} eventos={eventos} meu={meu} pagamento={pagamento} />
  if (!meu) return <Encerrado tom="info" texto="Este frete já foi fechado com outro motorista." />

  if (frete.status === 'ACEITO') {
    return (
      <div className="frete-m__painel" aria-live="polite">
        <FechadoComVoce frete={frete} nome={nome} pagamento={pagamento} pago={pago} inicio={inicio} desistencia={desistencia} aoMudar={aoMudar} />
      </div>
    )
  }
  return <DepoisDaSaida frete={frete} eventos={eventos} pagamento={pagamento} aoMudar={aoMudar} />
}

/** Na vitrine: a proposta que já foi, o que falta para poder negociar, ou aceitar e propor. */
function Aberto({ dados, aoMudar }: { dados: Dados; aoMudar: () => void }) {
  if (dados.minha) return <MinhaProposta proposta={dados.minha} frete={dados.frete} aoMudar={aoMudar} />
  if (dados.impedimento) return <Impedido impedimento={dados.impedimento} />
  return <Negociar frete={dados.frete} aoMudar={aoMudar} />
}

const esperaPix = (meu: boolean, frete: Frete, pago: boolean) => meu && frete.status === 'ACEITO' && !pago

/** Desistir de um frete fechado: o motivo vai para a API e o painel troca pelo aviso de cancelado. */
function useDesistencia(freteId: string, pago: boolean) {
  const [desistindo, setDesistindo] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const [erroCancelar, setErroCancelar] = useState<string | null>(null)
  const [desistiu, setDesistiu] = useState<{ pix: boolean } | null>(null)

  async function desistir(motivo: string) {
    setCancelando(true)
    setErroCancelar(null)
    try {
      await api('POST', `/api/fretes/${freteId}/cancelamento`, { motivo })
      setDesistindo(false)
      setDesistiu({ pix: pago })
    } catch (e) {
      setErroCancelar(comoProblema(e).detail)
    } finally {
      setCancelando(false)
    }
  }

  return { desistindo, setDesistindo, cancelando, erroCancelar, desistiu, desistir }
}

/** Carreguei, iniciar viagem: o frete passa a em trânsito. */
function useInicio(freteId: string, aoMudar: () => void) {
  const [iniciando, setIniciando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function iniciar() {
    setIniciando(true)
    setErro(null)
    try {
      await api('POST', `/api/fretes/${freteId}/inicio`)
      aoMudar()
    } catch (e) {
      setErro(comoProblema(e).detail)
      setIniciando(false)
    }
  }

  return { iniciando, erro, iniciar }
}

function Cancelado({ frete, eventos, meu, pagamento }: { frete: Frete; eventos: EventoFrete[]; meu: boolean; pagamento: Pagamento | null }) {
  return (
    <Encerrado tom="perigo" texto={quemCancelou(frete, eventos, meu)}>
      {meu && frete.motivoCancelamento && <p className="frete-c__texto--menor">Motivo: {frete.motivoCancelamento}</p>}
      {meu && pagamento?.status === 'ESTORNADO' && <p className="frete-c__texto--menor">O Pix voltou para quem pagou.</p>}
    </Encerrado>
  )
}

/** Fechado com este motorista: esperar o Pix, sair (com ou sem conferir o rosto) ou desistir. */
function FechadoComVoce({ frete, nome, pagamento, pago, inicio, desistencia, aoMudar }: {
  frete: Frete; nome: string; pagamento: Pagamento | null; pago: boolean
  inicio: ReturnType<typeof useInicio>; desistencia: ReturnType<typeof useDesistencia>; aoMudar: () => void
}) {
  const valor = pagamento?.valorTotal ?? frete.valorAcordado ?? frete.valor
  return (
    <>
      {pago ? (
        <>
          <p className="frete-m__estado frete-m__estado--garantido">
            <Certo />
            Pix confirmado: {valor != null ? brl(valor) : 'valor'} guardado
          </p>
          <Chegada frete={frete} onde="coleta" aoMudar={aoMudar} />
          <Sair frete={frete} nome={nome} inicio={inicio} aoMudar={aoMudar} />
        </>
      ) : (
        <>
          <p className="frete-m__estado frete-m__estado--info">Fechado com {nome}. Esperando o Pix.</p>
          <p className="frete-c__texto--menor">Não saia para a coleta antes de aparecer “Pix confirmado”.</p>
        </>
      )}
      <button type="button" className="botao botao--fantasma frete-c__cancelar" aria-haspopup="dialog" onClick={() => desistencia.setDesistindo(true)}>Desistir do frete</button>
      <CancelarComMotivo
        aberta={desistencia.desistindo}
        titulo={`Desistir do frete de ${nome}?`}
        texto={`Avisamos ${nome} na hora${pago && valor != null ? `, e o Pix de ${brl(valor)} volta para quem pagou` : ''}. Depois que a carga sai, não dá mais para desistir.`}
        pergunta="Por que você vai desistir?"
        motivos={MOTIVOS}
        rotuloConfirmar="Sim, desistir do frete"
        rotuloManter="Continuar com o frete"
        enviando={desistencia.cancelando}
        erro={desistencia.erroCancelar}
        aoConfirmar={desistencia.desistir}
        aoFechar={() => desistencia.setDesistindo(false)}
      />
    </>
  )
}

/** Com o Pix garantido, a saída: conferindo o rosto, se o frete pede, ou direto. */
function Sair({ frete, nome, inicio, aoMudar }: { frete: Frete; nome: string; inicio: ReturnType<typeof useInicio>; aoMudar: () => void }) {
  if (frete.exigirRostoNaSaida) return <SaidaComRosto freteId={frete.id} nome={nome} aoMudar={aoMudar} />
  return (
    <>
      {inicio.erro && <Aviso tom="perigo" titulo="Não deu para iniciar.">{inicio.erro}</Aviso>}
      <button type="button" className="botao botao--primario botao--largo" onClick={inicio.iniciar} disabled={inicio.iniciando}>{inicio.iniciando ? 'Iniciando…' : 'Carreguei, iniciar viagem'}</button>
    </>
  )
}

/** Depois da saída: na estrada, entregue (quando o saldo cai) ou pago (o que caiu). */
function DepoisDaSaida({ frete, eventos, pagamento, aoMudar }: { frete: Frete; eventos: EventoFrete[]; pagamento: Pagamento | null; aoMudar: () => void }) {
  if (frete.status === 'EM_TRANSITO') return <NaEstrada frete={frete} eventos={eventos} aoMudar={aoMudar} />
  if (frete.status === 'ENTREGUE') return <Entregue pagamento={pagamento} />
  if (frete.status === 'PAGO') return <Pago pagamento={pagamento} />
  return null
}

function NaEstrada({ frete, eventos, aoMudar }: { frete: Frete; eventos: EventoFrete[]; aoMudar: () => void }) {
  const saiu = [...eventos].reverse().find((e) => e.para === 'EM_TRANSITO')?.ocorridoEm
  return (
    <div className="frete-m__painel">
      <p className="frete-m__estado frete-m__estado--info" role="status">{saiu ? `Na estrada desde ${horaMinuto(saiu)}` : 'Na estrada'}</p>
      <Chegada frete={frete} onde="entrega" aoMudar={aoMudar} />
      <p className="frete-c__texto--menor">Na entrega: foto, assinatura de quem recebeu e GPS a até 500 m do destino. É isso que libera o pagamento.</p>
      <Link to={`/motorista/fretes/${frete.id}/entrega`} className="botao botao--primario botao--largo">Cheguei, registrar entrega</Link>
    </div>
  )
}

// Entregue: a pergunta do motorista é quando o saldo cai. Com contestação, por que não caiu.
function Entregue({ pagamento }: { pagamento: Pagamento | null }) {
  const saldo = pagamento?.valorSaldo ?? 0
  if (pagamento?.saldoBloqueado) {
    return (
      <div className="frete-m__painel">
        <p className="frete-m__estado frete-m__estado--alerta" role="status">Entrega contestada: o saldo de {brl(saldo)} fica parado até a análise.</p>
        <p className="frete-c__texto--menor">Um administrador do Fretaí confere a foto, a assinatura e o GPS do canhoto e decide.</p>
      </div>
    )
  }
  if (pagamento?.status === 'PENDENTE') {
    return (
      <div className="frete-m__painel">
        <p className="frete-m__estado frete-m__estado--alerta" role="status">Entrega registrada, mas o Pix deste frete ainda não foi pago.</p>
        <p className="frete-c__texto--menor">Quando o contratante pagar, o dinheiro cai na sua chave Pix depois do prazo de contestação.</p>
      </div>
    )
  }
  if (saldo <= 0) return <div className="frete-m__painel"><p className="frete-m__estado frete-m__estado--info" role="status">Entrega registrada.</p></div>
  return (
    <div className="frete-m__painel">
      <p className="frete-m__estado frete-m__estado--garantido" role="status"><Certo />Entrega registrada: saldo de {brl(saldo)} guardado</p>
      <p className="frete-c__texto--menor">
        {pagamento?.saldoLiberavelApos
          ? `Cai na sua chave Pix a partir de ${dataHora(pagamento.saldoLiberavelApos)}, se ninguém contestar a entrega.`
          : 'Cai na sua chave Pix depois do prazo de contestação.'}
      </p>
    </div>
  )
}

// Pago: o que caiu e quando, com centavos, porque aqui o total tem de bater com as parcelas.
function Pago({ pagamento }: { pagamento: Pagamento | null }) {
  const parcelas = pagamento ? recebimentos(pagamento) : []
  const total = parcelas.reduce((t, r) => t + r.valor, 0)
  const devolvido = pagamento?.valorDevolucao ?? 0
  return (
    <div className="frete-m__painel">
      {devolvido > 0 && parcelas.length === 0
        ? <p className="frete-m__estado frete-m__estado--info">Frete encerrado</p>
        : <p className="frete-m__estado frete-m__estado--garantido"><Certo />{parcelas.length > 0 ? `Frete pago: R$ ${reaisCentavos(total)}` : 'Frete pago'}</p>}
      {devolvido > 0 && <p className="frete-c__texto--menor">A contestação da entrega procedeu, e R$&nbsp;{reaisCentavos(devolvido)} do saldo voltaram para quem contratou.</p>}
      {parcelas.length > 1 && (
        <dl className="ficha ficha--compacta">
          {parcelas.map((r) => <div key={r.parcela}><dt>{r.parcela}</dt><dd>R$&nbsp;{reaisCentavos(r.valor)}{r.quando ? ` em ${diaMes(r.quando)}` : ''}</dd></div>)}
        </dl>
      )}
      {parcelas.length === 1 && parcelas[0].quando && <p className="frete-c__texto--menor">Caiu na sua chave Pix em {diaMes(parcelas[0].quando)}.</p>}
      <Link to="/motorista/extrato" className="frete-m__conta">Ver no extrato</Link>
    </div>
  )
}

const Certo = () => <svg className="icone-traco" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>

/** O frete saiu da vitrine: uma linha que diz por quê, o detalhe que houver e o caminho de volta à busca. */
function Encerrado({ tom, texto, children }: { tom: 'info' | 'perigo'; texto: string; children?: ReactNode }) {
  return (
    <div className="frete-m__painel">
      <p className={`frete-m__estado frete-m__estado--${tom}`}>{texto}</p>
      {children}
      <Link to="/motorista" className="botao botao--primario botao--largo">Ver outros fretes</Link>
    </div>
  )
}

/** Quem cancelou, pelo último evento do frete. Para quem não participa, só o fato: o histórico não é dele. */
function quemCancelou(frete: Frete, eventos: EventoFrete[], meu: boolean) {
  const autor = meu ? [...eventos].reverse().find((e) => e.para === 'CANCELADO')?.autorPapel : null
  if (autor === 'MOTORISTA') return 'Você desistiu deste frete.'
  if (autor === 'CLIENTE' || autor === 'EMPRESA') return `${nomeCurto(frete)} cancelou este frete.`
  return 'Este frete foi cancelado.'
}

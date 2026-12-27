import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { buscarEstadia } from '../../../api/estadia'
import type { Contato, Endereco, EventoFrete, Frete, Pagamento } from '../../../api/tipos'
import { useRecurso } from '../../../api/useRecurso'
import { estadiaDevida, fraseDoMotorista } from '../../../cobrancaDaEstadia'
import { CancelarComMotivo } from '../../../components/CancelarComMotivo'
import { BaseDaConta, ParadaDaEstadia } from '../../../components/ResumoEstadia'
import { contratante, diaMes, linkDeLigacao, maiuscula, reais, reaisCentavos, telefone as comMascara } from '../../../formato'
import { Icone } from '../../../icones/Icone'
import { linkMapa } from '../../../passo'
import { recebimentos } from '../../../recebimentos'
import { pixGarantido } from '../../../situacao'
import { devolvidoDoFrete } from '../../../taxa'
import { linkWhatsApp } from '../../../whatsapp'
import { type Dados, nomeCurto } from './dados'
import type { Viagem } from './viagem'

const MOTIVOS = ['Problema com o veículo', 'Não vou conseguir no dia', 'A carga é diferente do anunciado']
const brl = (v: number) => `R$ ${reais(v)}`

/** Embaixo da estrada: uma frase com o que está acontecendo, os detalhes dela e, com o frete fechado, para onde ir e com quem falar. */
export function Situacao({ dados, meu, aberto, viagem }: { dados: Dados; meu: boolean; aberto: boolean; viagem: Viagem }) {
  const { frete, contato } = dados
  const frase = oQueAcontece(dados, meu, aberto, viagem)
  if (!frase) return null
  const fechado = viagem.passo != null && frete.status !== 'PAGO'
  return (
    <section className="frete-m__agora" aria-label="Agora">
      <div className="frete-m__situacao" role="status">
        <p className={`frete-m__frase${frase.tom ? ` frete-m__frase--${frase.tom}` : ''}`}>{frase.texto}</p>
        {frase.detalhes}
      </div>
      {fechado && <ParaOndeECom frete={frete} contato={contato} semBotao={viagem.passo?.acao === 'conversar'} />}
    </section>
  )
}

type Frase = { texto: string; tom?: 'alerta' | 'perigo'; detalhes?: ReactNode }

function oQueAcontece(dados: Dados, meu: boolean, aberto: boolean, { passo, pagamento, desistencia }: Viagem): Frase | null {
  const { frete, eventos } = dados
  if (desistencia.desistiu) return { texto: `Frete cancelado. Avisamos ${nomeCurto(frete)}${desistencia.desistiu.pix ? ', e o Pix volta para quem pagou.' : '.'}`, tom: 'perigo' }
  if (passo) return { texto: passo.frase, tom: precisaDeAtencao(frete, pagamento) ? 'alerta' : undefined, detalhes: <Detalhes frete={frete} pagamento={pagamento} /> }
  // Quem abre um frete cancelado, ou fechado com outro motorista (por um link antigo ou pela lista de Concluídos),
  // tem de ler o que aconteceu, e não uma tela sem botão.
  if (frete.status === 'CANCELADO') return { texto: quemCancelou(frete, eventos, meu), tom: 'perigo', detalhes: meu && <DetalhesDoCancelado frete={frete} pagamento={pagamento} /> }
  if (!aberto) return { texto: 'Este frete já foi fechado com outro motorista.' }
  if (dados.minha) return { texto: `Proposta enviada: ${brl(dados.minha.valor)}. ${maiuscula(contratante(frete).quem)} decide.` }
  if (dados.impedimento) return { texto: dados.impedimento.titulo, tom: 'alerta', detalhes: <p>{dados.impedimento.texto}</p> }
  return dados.recusada && { texto: `${maiuscula(contratante(frete).quem)} recusou sua proposta de ${brl(dados.recusada.valor)}.`, tom: 'alerta', detalhes: <p>O frete continua aberto. Você pode propor outro valor.</p> }
}

const precisaDeAtencao = (frete: Frete, p: Pagamento | null) =>
  (frete.status === 'ACEITO' && !pixGarantido(p)) || (frete.status === 'ENTREGUE' && (p?.saldoBloqueado || p?.status === 'PENDENTE'))

function Detalhes({ frete, pagamento }: { frete: Frete; pagamento: Pagamento | null }) {
  const onde = frete.status === 'ACEITO' ? 'coleta' : 'entrega'
  if (frete.status === 'PAGO') return <><EstadiaFechada frete={frete} /><Parcelas pagamento={pagamento} /></>
  if (frete.status === 'ENTREGUE') {
    return (
      <>
        {pagamento?.saldoBloqueado && <p>Um administrador do Fretaí confere a foto, a assinatura e o GPS do canhoto e decide.</p>}
        <EstadiaFechada frete={frete} />
      </>
    )
  }
  if (!frete.estadia?.[onde]) return null
  return <><ParadaDaEstadia estadia={frete.estadia} onde={onde} /><BaseDaConta estadia={frete.estadia} /></>
}

/** O tempo parado virou dinheiro: quanto é, quem paga e se já caiu. É outro Pix, fora do saldo do frete. */
function EstadiaFechada({ frete }: { frete: Frete }) {
  const devida = estadiaDevida(frete)
  const [estado] = useRecurso(() => buscarEstadia(frete), [frete.id, devida])
  if (devida <= 0 || estado.fase === 'carregando') return null
  if (estado.fase === 'erro') return <p>Estadia de R$&nbsp;{reaisCentavos(devida)}. Não deu para conferir agora se ela já foi paga.</p>
  return <p>{fraseDoMotorista(devida, estado.dados, nomeCurto(frete))}</p>
}

/** O que caiu e quando, com centavos: o total da frase tem de bater com as parcelas. */
function Parcelas({ pagamento }: { pagamento: Pagamento | null }) {
  const parcelas = pagamento ? recebimentos(pagamento) : []
  const devolvido = pagamento ? devolvidoDoFrete(pagamento) : 0
  return (
    <>
      {devolvido > 0 && <p>A contestação da entrega procedeu, e R$&nbsp;{reaisCentavos(devolvido)} do saldo {pagamento?.devolvidoEm ? 'voltaram' : 'estão voltando'} para quem contratou.</p>}
      {parcelas.length > 0 && (
        <dl className="ficha ficha--compacta">
          {parcelas.map((r) => <div key={r.parcela}><dt>{r.parcela}</dt><dd>R$&nbsp;{reaisCentavos(r.valor)}{r.quando ? ` em ${diaMes(r.quando)}` : ''}</dd></div>)}
        </dl>
      )}
      <Link to="/motorista/extrato" className="frete-m__conta">Ver no extrato</Link>
    </>
  )
}

const DetalhesDoCancelado = ({ frete, pagamento }: { frete: Frete; pagamento: Pagamento | null }) => (
  <>
    {frete.motivoCancelamento && <p>Motivo: {frete.motivoCancelamento}</p>}
    {pagamento?.status === 'ESTORNADO' && <p>O Pix voltou para quem pagou.</p>}
    <EstadiaFechada frete={frete} />
  </>
)

/**
 * Antes da saída, a coleta e a entrega; na estrada, só a entrega. O mapa abre no app do celular.
 * semBotao: esperando o Pix, conversar já é o botão do painel, e dois iguais na tela seria repetir.
 */
function ParaOndeECom({ frete, contato, semBotao }: { frete: Frete; contato: Contato | null; semBotao: boolean }) {
  const nome = nomeCurto(frete)
  return (
    <div className="frete-m__linhas">
      {frete.status === 'ACEITO' && <Onde titulo="Coleta" endereco={frete.coleta} />}
      {frete.status !== 'ENTREGUE' && <Onde titulo="Entrega" endereco={frete.entrega} />}
      {frete.status !== 'ENTREGUE' && frete.nomeDestinatario && <QuemRecebe nome={frete.nomeDestinatario} telefone={frete.telefoneDestinatario} />}
      {contato && (
        <div className="frete-m__linha">
          <p><strong>{nome}</strong><span>Não combine pagamento fora do Fretaí.</span></p>
          {!semBotao && (
            <a className="botao botao--secundario" href={linkWhatsApp(contato.telefone)} target="_blank" rel="noreferrer" aria-label={`Conversar com ${nome} no WhatsApp`}>
              <Icone nome="conversa" />
              Conversar
            </a>
          )}
        </div>
      )}
    </div>
  )
}

function QuemRecebe({ nome, telefone }: { nome: string; telefone: string | null }) {
  return (
    <div className="frete-m__linha">
      <p><strong>Quem recebe</strong><span>{nome}</span>{telefone && <span>{comMascara(telefone)}</span>}</p>
      {telefone && (
        <a className="botao botao--secundario" href={linkDeLigacao(telefone)} aria-label={`Ligar para ${nome}`}>
          <Icone nome="telefone" />
          Ligar
        </a>
      )}
    </div>
  )
}

function Onde({ titulo, endereco }: { titulo: string; endereco: Endereco }) {
  return (
    <div className="frete-m__linha">
      <p><strong>{titulo}</strong><span>{endereco.enderecoCompleto ?? `${endereco.cidade}/${endereco.uf}`}</span></p>
      <a className="botao botao--secundario" href={linkMapa(endereco)} target="_blank" rel="noreferrer" aria-label={`Mapa: abrir a rota até a ${titulo.toLowerCase()}`}>
        <Icone nome="lugar" />
        Mapa
      </a>
    </div>
  )
}

/** Fica no fim da página, longe do botão da viagem. Só antes da saída: depois que a carga sai, não dá mais. */
export function Desistir({ frete, viagem: { desistencia, pagamento } }: { frete: Frete; viagem: Viagem }) {
  const nome = nomeCurto(frete)
  const valor = pagamento?.valorTotal ?? frete.valorAcordado ?? frete.valor
  return (
    <>
      <button type="button" className="botao botao--fantasma frete-c__cancelar" aria-haspopup="dialog" onClick={() => desistencia.setDesistindo(true)}>Desistir do frete</button>
      <CancelarComMotivo
        aberta={desistencia.desistindo}
        titulo={`Desistir do frete de ${nome}?`}
        texto={`Avisamos ${nome} na hora${pixGarantido(pagamento) && valor != null ? `, e o Pix de ${brl(valor)} volta para quem pagou` : ''}. Depois que a carga sai, não dá mais para desistir.`}
        pergunta="Por que você vai desistir?"
        motivos={MOTIVOS}
        rotuloConfirmar="Sim, desistir do frete"
        rotuloManter="Continuar com o frete"
        enviando={desistencia.cancelando}
        erro={desistencia.erro}
        aoConfirmar={desistencia.desistir}
        aoFechar={() => desistencia.setDesistindo(false)}
      />
    </>
  )
}

/** Quem cancelou, pelo último evento do frete. Para quem não participa, só o fato: o histórico não é dele. */
function quemCancelou(frete: Frete, eventos: EventoFrete[], meu: boolean) {
  const autor = meu ? [...eventos].reverse().find((e) => e.para === 'CANCELADO')?.autorPapel : null
  if (autor === 'MOTORISTA') return 'Você desistiu deste frete.'
  if (autor === 'CLIENTE' || autor === 'EMPRESA') return `${nomeCurto(frete)} cancelou este frete.`
  return 'Este frete foi cancelado.'
}

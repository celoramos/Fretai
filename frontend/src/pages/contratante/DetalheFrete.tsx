import { useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { api, comoProblema } from '../../api/cliente'
import type { EventoFrete, Frete, Pagamento, Problema, Proposta } from '../../api/tipos'
import { ouNulo, useRecurso } from '../../api/useRecurso'
import { Avaliar } from '../../components/Avaliar'
import { Ocorrencias } from '../../components/Ocorrencias'
import { ResumoEstadia } from '../../components/ResumoEstadia'
import { CancelarFrete } from '../../components/CancelarFrete'
import { ChipPiso, SeloGarantido, Valor } from '../../components/Dinheiro'
import { DocumentosParaContratante } from '../../components/Documentos'
import { LiberarSaida } from '../../components/LiberarSaida'
import { Estrada } from '../../components/Estrada'
import { Aviso, ErroCarga, Esqueleto, Indicador, StatusFreteEtiqueta, Vazio } from '../../components/ui'
import { dataHora, PAPEL, reais, reaisCentavos, STATUS_FRETE, telefone } from '../../formato'
import { useTitulo } from '../../useTitulo'
import { useListaAoLado } from '../empresa/listaAoLado'
import { Comparador } from './Comparador'
import { PainelEntrega } from './PainelEntrega'

const ABAS = [
  { id: 'propostas', rotulo: 'Propostas' },
  { id: 'pagamento', rotulo: 'Pagamento' },
  { id: 'entrega', rotulo: 'Entrega' },
  { id: 'documentos', rotulo: 'Documentos' },
  { id: 'historico', rotulo: 'Histórico' },
] as const
type Aba = (typeof ABAS)[number]['id']

/*
 * Um frete visto por quem contratou: a empresa ou o cliente pessoa física. As duas veem o mesmo (propostas,
 * Pix, canhoto, documentos, histórico); o que muda vem do próprio frete: para onde voltar, se dá para editar
 * (só o anúncio de empresa, como na API) e o resumo do pedido, que o cliente digitou uma vez só.
 */
export function DetalheFrete() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const aba = (params.get('aba') as Aba | null) ?? 'propostas'
  // Vindo de "Publicar frete" ou de "Editar frete": a confirmação aparece uma vez, no lugar onde o frete já está.
  const vindo = useLocation().state as Vindo | null
  const { aoMudarFrete } = useListaAoLado()

  const [estado, carregarDeNovo] = useRecurso(async () => {
    const [frete, eventos, propostas, pagamento] = await Promise.all([
      api<Frete>('GET', `/api/fretes/${id}`),
      api<EventoFrete[]>('GET', `/api/fretes/${id}/eventos`),
      api<Proposta[]>('GET', `/api/fretes/${id}/propostas`),
      ouNulo(api<Pagamento>('GET', `/api/fretes/${id}/pagamento`)),
    ])
    return { frete, eventos, propostas, pagamento }
  }, [id])
  const recarregar = () => {
    carregarDeNovo()
    aoMudarFrete()
  }

  useTitulo(estado.fase === 'pronto' ? `${estado.dados.frete.coleta.cidade} para ${estado.dados.frete.entrega.cidade}` : 'Frete')

  if (estado.fase === 'carregando') return <div className="detalhe-e">{estado.mostrarEsqueleto && <><Esqueleto linhas={3} /><Esqueleto linhas={8} /></>}</div>
  if (estado.fase === 'erro') return <div className="detalhe-e"><ErroCarga problema={estado.problema} tentarDeNovo={recarregar} /></div>

  const { frete, eventos, propostas, pagamento } = estado.dados
  const garantido = pagamento != null && ['RETIDO', 'ADIANTAMENTO_LIBERADO', 'LIBERADO'].includes(pagamento.status)
  const doCliente = frete.cliente != null

  return (
    <div className="detalhe-e">
      <Link to={doCliente ? '/cliente' : '/empresa'} className="voltar">{doCliente ? 'Seus fretes' : 'Todos os fretes'}</Link>
      <AvisoDeVolta vindo={vindo} />
      <CabecaDoFrete frete={frete} eventos={eventos} pagamento={estado.dados.pagamento} garantido={garantido} />

      <LiberarSaida frete={frete} aoMudar={recarregar} className="cartao bloco" />

      <AbasDoFrete aba={aba} abertas={propostas.filter((p) => p.status === 'ENVIADA').length} aoEscolher={(a) => setParams({ aba: a })} />
      <PainelDaAba aba={aba} dados={estado.dados} aoMudar={recarregar} />

      <CancelarFrete frete={frete} pago={garantido} aoCancelar={recarregar} />
    </div>
  )
}

type Vindo = { publicado?: boolean; editado?: boolean }
type Dados = { frete: Frete; eventos: EventoFrete[]; propostas: Proposta[]; pagamento: Pagamento | null }

/** A confirmação de quem acabou de publicar ou editar o frete. */
function AvisoDeVolta({ vindo }: { vindo: Vindo | null }) {
  if (!(vindo?.publicado || vindo?.editado)) return null
  return (
    <div aria-live="polite">
      {vindo.publicado
        ? <Aviso tom="info" titulo="Frete publicado.">Motoristas perto da coleta já recebem o aviso. As propostas aparecem aqui.</Aviso>
        : <Aviso tom="info" titulo="Frete atualizado.">A distância e o piso ANTT abaixo já são os dos dados novos.</Aviso>}
    </div>
  )
}

/** O topo do frete: situação, valor, o pedido do cliente e a estrada, com o caminhão e o dinheiro. */
function CabecaDoFrete({ frete, eventos, pagamento, garantido }: { frete: Frete; eventos: EventoFrete[]; pagamento: Pagamento | null; garantido: boolean }) {
  return (
    <header className="detalhe-e__cabeca cartao">
      <div className="detalhe-e__resumo">
        <div className="detalhe-e__linha-status">
          <StatusFreteEtiqueta status={frete.status} visao="contratante" />
          {garantido && <SeloGarantido />}
          {/* Só anúncio de empresa, e só antes da primeira proposta: é o que a API aceita (Frete.revisar). */}
          {frete.empresa && frete.status === 'PUBLICADO' && (
            <Link to={`/empresa/fretes/${frete.id}/editar`} className="botao botao--secundario detalhe-e__editar">Editar frete</Link>
          )}
        </div>
        <ValorDoFrete frete={frete} />
      </div>
      <h1 className="visualmente-oculto">Frete de {frete.coleta.cidade} para {frete.entrega.cidade}</h1>
      {frete.cliente != null && <Pedido frete={frete} />}
      {frete.status === 'CANCELADO' && (
        <Aviso tom="perigo" titulo="Frete cancelado">{frete.motivoCancelamento ? `Motivo: ${frete.motivoCancelamento}` : 'O frete foi cancelado antes da viagem.'}</Aviso>
      )}
      <Estrada frete={frete} eventos={eventos} pagamento={pagamento} visao="contratante" embutida />
    </header>
  )
}

function ValorDoFrete({ frete }: { frete: Frete }) {
  const valor = frete.valorAcordado ?? frete.valorTotal ?? frete.valor
  return (
    <div className="detalhe-e__valor">
      {valor != null && !(frete.valorACombinar && !frete.valorAcordado) ? <Valor valor={valor} tamanho="grande" /> : <span className="card-frete__combinar">A combinar</span>}
      <ChipPiso preco={frete.preco} valor={valor} />
    </div>
  )
}

function AbasDoFrete({ aba, abertas, aoEscolher }: { aba: Aba; abertas: number; aoEscolher: (aba: Aba) => void }) {
  return (
    <div className="abas" role="tablist" aria-label="Detalhes do frete">
      {ABAS.map((a) => (
        <button key={a.id} type="button" role="tab" id={`aba-${a.id}`} aria-selected={aba === a.id} aria-controls="painel-frete" className="abas__aba"
          onClick={() => aoEscolher(a.id)}>
          {aba === a.id && <Indicador id="aba-frete" forma="linha" />}
          {a.rotulo}
          {a.id === 'propostas' && abertas > 0 && <span className="abas__n">{abertas}</span>}
        </button>
      ))}
    </div>
  )
}

function PainelDaAba({ aba, dados, aoMudar }: { aba: Aba; dados: Dados; aoMudar: () => void }) {
  const { frete, eventos, propostas, pagamento } = dados
  return (
    <div id="painel-frete" role="tabpanel" aria-labelledby={`aba-${aba}`} className="detalhe-e__painel">
      {aba === 'propostas' && <Comparador frete={frete} propostas={propostas} aoMudar={aoMudar} />}
      {aba === 'pagamento' && <PainelPagamento frete={frete} pagamento={pagamento} aoMudar={aoMudar} />}
      {aba === 'entrega' && <PainelEntrega frete={frete} aoMudar={aoMudar} />}
      {aba === 'entrega' && frete.motorista && <Ocorrencias frete={frete} souMotorista={false} />}
      {aba === 'entrega' && <AvaliacaoDoMotorista frete={frete} />}
      {aba === 'documentos' && (
        <section className="cartao bloco" aria-label="Documentos dos motoristas">
          <DocumentosParaContratante freteId={frete.id} status={frete.status} nomes={nomesDosMotoristas(frete, propostas)} />
        </section>
      )}
      {aba === 'historico' && <Historico eventos={eventos} />}
    </div>
  )
}

/** Nome de cada motorista que propôs ou leva o frete, pelo id. */
function nomesDosMotoristas(frete: Frete, propostas: Proposta[]) {
  return Object.fromEntries([...propostas.map((p) => [p.motorista.id, p.motorista.nome]), ...(frete.motorista ? [[frete.motorista.id, frete.motorista.nome]] : [])])
}

/** Depois da entrega, quem contratou avalia o motorista. */
function AvaliacaoDoMotorista({ frete }: { frete: Frete }) {
  if ((frete.status !== 'ENTREGUE' && frete.status !== 'PAGO') || !frete.motorista) return null
  return (
    <section className="bloco cartao" aria-labelledby="avaliacao-motorista">
      <h2 id="avaliacao-motorista" className="bloco__titulo">Avaliação do motorista</h2>
      <Avaliar freteId={frete.id} lado="CONTRATANTE" nomeAvaliado={frete.motorista.nome.split(' ')[0]} />
    </section>
  )
}

/**
 * O pedido do cliente de volta, para conferir sem abrir nada: o que vai, quem recebe e o adicional de feriado,
 * que entrou no valor sem o cliente digitar.
 */
function Pedido({ frete }: { frete: Frete }) {
  return (
    <dl className="ficha ficha--compacta">
      <div><dt>O que vai</dt><dd>{frete.descricaoCarga}{frete.pesoKg != null && `, ${reais(frete.pesoKg)} kg`}</dd></div>
      {frete.nomeDestinatario && (
        <div><dt>Quem recebe</dt><dd>{frete.nomeDestinatario}{frete.telefoneDestinatario && ` · ${telefone(frete.telefoneDestinatario)}`}</dd></div>
      )}
      {frete.adicionalFeriado != null && frete.valor != null && (
        <div>
          <dt>Feriado</dt>
          <dd>{frete.nomeFeriado ?? 'Coleta em feriado'}: R$&nbsp;{reais(frete.valor)} mais R$&nbsp;{reais(frete.adicionalFeriado)} de adicional</dd>
        </div>
      )}
    </dl>
  )
}

function PainelPagamento({ frete, pagamento, aoMudar }: { frete: Frete; pagamento: Pagamento | null; aoMudar: () => void }) {
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const [copiado, setCopiado] = useState(false)
  const aceito = !['PUBLICADO', 'PROPOSTA_ENVIADA', 'CANCELADO'].includes(frete.status)

  async function gerar() {
    setEnviando(true)
    setProblema(null)
    try {
      await api('POST', `/api/fretes/${frete.id}/pagamento`)
      aoMudar()
    } catch (e) {
      setProblema(comoProblema(e))
    } finally {
      setEnviando(false)
    }
  }

  async function copiar(texto: string) {
    await navigator.clipboard.writeText(texto)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  if (!aceito) {
    return <Vazio titulo="A cobrança abre depois do aceite.">Aceite uma proposta e o Pix é gerado aqui. O dinheiro fica guardado até a entrega.</Vazio>
  }
  if (!pagamento) {
    return (
      <div className="pagamento-e cartao" aria-live="polite">
        <Aviso tom="info" titulo="Gere o Pix para o motorista poder carregar.">
          O valor fica retido no provedor de pagamento. O adiantamento sai na saída e o saldo com o canhoto.
        </Aviso>
        {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
        <button type="button" className="botao botao--primario" onClick={gerar} disabled={enviando}>{enviando ? 'Gerando…' : 'Gerar cobrança Pix'}</button>
      </div>
    )
  }
  return (
    <div className="pagamento-e cartao">
      {pagamento.status === 'PENDENTE' && <PixPendente pagamento={pagamento} copiado={copiado} copiar={copiar} />}
      <DatasDoPagamento pagamento={pagamento} />
      {frete.estadia && <ResumoEstadia estadia={frete.estadia} />}
    </div>
  )
}

/** O QR Code e o copia e cola de um Pix ainda não pago. O "copiado" fica no painel, que não sai da tela. */
function PixPendente({ pagamento, copiado, copiar }: { pagamento: Pagamento; copiado: boolean; copiar: (texto: string) => Promise<void> }) {
  return (
    <div className="pix">
      {pagamento.pixQrCodeBase64 && <img className="pix__qr" src={`data:image/png;base64,${pagamento.pixQrCodeBase64}`} width={220} height={220} alt="QR Code do Pix" />}
      <div className="pix__texto">
        <p className="bloco__titulo">Pix copia e cola</p>
        {pagamento.pixCopiaECola && <code className="pix__codigo">{pagamento.pixCopiaECola}</code>}
        <div className="pix__acoes" aria-live="polite">
          {pagamento.pixCopiaECola && <button type="button" className="botao botao--secundario" onClick={() => copiar(pagamento.pixCopiaECola ?? '')}>{copiado ? 'Copiado' : 'Copiar código'}</button>}
          {pagamento.vencimento && <span className="detalhe">Vence {dataHora(pagamento.vencimento)}</span>}
        </div>
      </div>
    </div>
  )
}

function DatasDoPagamento({ pagamento }: { pagamento: Pagamento }) {
  return (
    <dl className="ficha ficha--compacta">
      <div><dt>Total</dt><dd>R$&nbsp;{reais(pagamento.valorTotal)}</dd></div>
      {pagamento.pagoEm && <div><dt>Pago em</dt><dd>{dataHora(pagamento.pagoEm)}</dd></div>}
      {pagamento.adiantamentoLiberadoEm && <div><dt>Adiantamento liberado</dt><dd>{dataHora(pagamento.adiantamentoLiberadoEm)}</dd></div>}
      {pagamento.saldoLiberadoEm && <div><dt>Saldo liberado</dt><dd>{dataHora(pagamento.saldoLiberadoEm)}</dd></div>}
      {pagamento.valorDevolucao > 0 && pagamento.status !== 'ESTORNADO' && (
        <div>
          <dt>Volta para você</dt>
          <dd>R$&nbsp;{reaisCentavos(pagamento.valorDevolucao)}{pagamento.devolvidoEm ? `, devolvidos em ${dataHora(pagamento.devolvidoEm)}` : ', a caminho'}</dd>
        </div>
      )}
      {pagamento.estornadoEm && <div><dt>Estornado</dt><dd>{dataHora(pagamento.estornadoEm)}</dd></div>}
    </dl>
  )
}

function Historico({ eventos }: { eventos: EventoFrete[] }) {
  if (eventos.length === 0) return <Vazio titulo="Nada registrado ainda.">Cada mudança de situação deste frete aparece aqui, com data, hora e quem fez.</Vazio>
  return (
    <div className="tabela-rolagem cartao">
      <table className="tabela">
        <thead>
          <tr><th scope="col">Quando</th><th scope="col">Mudança</th><th scope="col">Quem</th><th scope="col">Observação</th></tr>
        </thead>
        <tbody>
          {[...eventos].reverse().map((e) => (
            <tr key={`${e.ocorridoEm}-${e.para}`}>
              <td className="tabela__num">{dataHora(e.ocorridoEm)}</td>
              <td>{e.de && e.de !== e.para ? `${STATUS_FRETE[e.de].contratante} → ` : ''}{STATUS_FRETE[e.para].contratante}</td>
              <td>{e.autorPapel ? PAPEL[e.autorPapel] : 'Sistema'}</td>
              <td>{e.observacao ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

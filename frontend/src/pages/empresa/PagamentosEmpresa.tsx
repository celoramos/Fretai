import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/cliente'
import { buscarEstadia } from '../../api/estadia'
import type { CobrancaEstadia, Frete, Pagamento, Pagina, StatusPagamento } from '../../api/tipos'
import { ouNulo, useRecurso } from '../../api/useRecurso'
import { estadiaDevida } from '../../cobrancaDaEstadia'
import { Valor } from '../../components/Dinheiro'
import { Etiqueta, ErroCarga, Esqueleto, Km, Vazio } from '../../components/ui'
import { dataCurta, dataHora, reaisCentavos, type Tom } from '../../formato'
import { useSessao } from '../../sessao'
import { comTaxa } from '../../taxa'
import { useTitulo } from '../../useTitulo'

/** O mesmo status, dito do lado de quem pagou: o motorista lê "aguardando o Pix", a empresa lê "Pix a pagar". */
const SITUACAO: Record<StatusPagamento | 'SEM_PIX', { rotulo: string; tom: Tom }> = {
  SEM_PIX: { rotulo: 'Pix a pagar', tom: 'alerta' },
  PENDENTE: { rotulo: 'Pix a pagar', tom: 'alerta' },
  RETIDO: { rotulo: 'Pago, em garantia', tom: 'garantido' },
  ADIANTAMENTO_LIBERADO: { rotulo: 'Adiantamento repassado', tom: 'garantido' },
  LIBERADO: { rotulo: 'Repassado ao motorista', tom: 'garantido' },
  ESTORNADO: { rotulo: 'Devolvido a você', tom: 'neutro' },
}

/** A estadia é outro Pix, que só existe depois da entrega: null enquanto não foi gerado. */
type Linha = { frete: Frete; pagamento: Pagamento | null; estadia: CobrancaEstadia | null }

/** Depois de uma contestação que procede, o saldo tem dois destinos. */
function divisaoDoSaldo(p: Pagamento) {
  const devolucao = `R$\u00a0${reaisCentavos(p.valorDevolucao)} ${p.devolvidoEm ? `devolvidos em ${dataCurta(p.devolvidoEm)}` : 'voltando para você'}`
  return p.valorSaldo > 0 ? `Contestação: R$\u00a0${reaisCentavos(p.valorSaldo)} do saldo para o motorista; ${devolucao}` : `Contestação: ${devolucao}`
}

/** Para onde foi o dinheiro depois do Pix: o repasse ao motorista em duas partes, ou a devolução. */
function repasse({ pagamento: p }: Linha) {
  if (!p || p.status === 'PENDENTE') return '—'
  if (p.status === 'ESTORNADO') return p.estornadoEm ? `Devolvido em ${dataCurta(p.estornadoEm)}` : 'Devolvido'
  if (p.valorDevolucao > 0) return divisaoDoSaldo(p)
  if (p.status === 'LIBERADO') return p.saldoLiberadoEm ? `Tudo repassado; saldo em ${dataCurta(p.saldoLiberadoEm)}` : 'Tudo repassado'
  const adiantamento = p.adiantamentoLiberadoEm ? `Adiantamento em ${dataCurta(p.adiantamentoLiberadoEm)}` : 'Adiantamento na saída para a viagem'
  const saldo = p.saldoBloqueado ? 'saldo retido pela contestação'
    : p.saldoLiberavelApos ? `saldo a partir de ${dataHora(p.saldoLiberavelApos)}` : 'saldo depois da entrega'
  return `${adiantamento}; ${saldo}`
}

/*
 * Pagamentos da empresa: cada Pix de frete fechado, o que já foi repassado ao motorista e o que o
 * Fretaí ainda guarda em garantia. Fretes sem motorista ainda não têm cobrança e não entram.
 */
export function PagamentosEmpresa() {
  useTitulo('Pagamentos')
  const { conta } = useSessao()
  const empresaId = conta?.empresaId ?? ''
  const [estado, recarregar] = useRecurso(async () => {
    const pagina = await api<Pagina<Frete>>('GET', `/api/fretes/empresa/${empresaId}?size=100`)
    const fechados = pagina.content.filter((f) => !['PUBLICADO', 'PROPOSTA_ENVIADA'].includes(f.status))
    const [pagamentos, estadias] = await Promise.all([
      Promise.all(fechados.map((f) => ouNulo(api<Pagamento>('GET', `/api/fretes/${f.id}/pagamento`)))),
      Promise.all(fechados.map(buscarEstadia)),
    ])
    return fechados.map((frete, i) => ({ frete, pagamento: pagamentos[i], estadia: estadias[i] })).filter((l) => temFrete(l) || estadiaDevida(l.frete) > 0)
  }, [empresaId])

  return (
    <div className="fretes-e">
      <h1 className="titulo-pagina">Pagamentos</h1>
      {estado.fase === 'carregando' && (estado.mostrarEsqueleto ? <><Esqueleto linhas={2} /><Esqueleto linhas={5} /></> : <div className="reserva-tabela" />)}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && estado.dados.length === 0 && (
        <Vazio titulo="Nenhum pagamento ainda." acao={<Link to="/empresa" className="botao botao--secundario">Ver os fretes</Link>}>
          O Pix de um frete é gerado quando você aceita a proposta de um motorista.
        </Vazio>
      )}
      {estado.fase === 'pronto' && estado.dados.length > 0 && <Tabela linhas={estado.dados} />}
    </div>
  )
}

/** Cancelado antes de gerar o Pix não tem dinheiro do frete para mostrar; só a estadia, se o motorista já esperava. */
const temFrete = ({ frete, pagamento }: Linha) => pagamento != null || frete.status === 'ACEITO'

function somarEstadia({ frete, estadia }: Linha) {
  if (!estadia || estadia.status === 'PENDENTE') return { pago: 0, garantia: 0, aPagar: estadiaDevida(frete) }
  return { pago: estadia.valor, garantia: estadia.status === 'RETIDO' ? estadia.valor : 0, aPagar: 0 }
}

/** O que o Pix cobra ou cobrou, com a taxa do Fretaí: é o número que a empresa vê no extrato do banco. */
function valorDoPix({ frete, pagamento }: Linha) {
  if (pagamento) return pagamento.valorCobrado
  const valor = frete.valorAcordado ?? frete.valorTotal
  return comTaxa(valor, frete.taxaPercentual)?.total ?? valor
}

/** Os totais do resumo: o que já foi pago, o que está em garantia, o que falta pagar e o que voltou. */
function somar(linhas: Linha[]) {
  let pago = 0
  let garantia = 0
  let aPagar = 0
  let devolvido = 0
  for (const linha of linhas) {
    const { pagamento: p } = linha
    const estadia = somarEstadia(linha)
    pago += estadia.pago
    garantia += estadia.garantia
    aPagar += estadia.aPagar
    if (!temFrete(linha)) continue
    if (!p || p.status === 'PENDENTE') aPagar += valorDoPix(linha) ?? 0
    else if (p.status === 'ESTORNADO') devolvido += p.valorCobrado
    else {
      // O que uma contestação mandou devolver fica em garantia até voltar de fato.
      const voltou = p.devolvidoEm ? p.valorDevolucao : 0
      pago += p.valorCobrado - voltou
      devolvido += voltou
      garantia += p.valorDevolucao - voltou
      if (p.status === 'RETIDO') garantia += p.valorAdiantamento + p.valorSaldo
      if (p.status === 'ADIANTAMENTO_LIBERADO') garantia += p.valorSaldo
    }
  }
  return { pago, garantia, aPagar, devolvido }
}

function Tabela({ linhas }: { linhas: Linha[] }) {
  const { pago, garantia, aPagar, devolvido } = somar(linhas)
  return (
    <>
      <section className="cartao pagamentos-e__resumo" aria-label="Resumo">
        <div className="pagamentos-e__numeros">
          <div className="dinheiro__parte">
            <p className="dinheiro__rotulo dinheiro__rotulo--garantido">Pago em Pix</p>
            <Valor valor={pago} tamanho="grande" centavos />
          </div>
          <div className="dinheiro__parte">
            <p className="dinheiro__rotulo">Em garantia no Fretaí</p>
            <Valor valor={garantia} tamanho="grande" centavos />
          </div>
          {aPagar > 0 && (
            <div className="dinheiro__parte">
              <p className="dinheiro__rotulo pagamentos-e__a-pagar">Pix a pagar</p>
              <Valor valor={aPagar} tamanho="grande" centavos />
            </div>
          )}
          {devolvido > 0 && (
            <div className="dinheiro__parte">
              <p className="dinheiro__rotulo">Devolvido</p>
              <Valor valor={devolvido} tamanho="grande" centavos />
            </div>
          )}
        </div>
        <p className="pagamentos-e__nota">Em garantia é o que já saiu da empresa e ainda não chegou ao motorista: o saldo só é repassado depois da entrega e do prazo de contestação.</p>
      </section>

      <div className="tabela-rolagem cartao">
        <table className="tabela">
          <thead>
            <tr>
              <th scope="col">Frete</th>
              <th scope="col">Pix pago</th>
              <th scope="col" className="tabela__num">Valor</th>
              <th scope="col">Situação</th>
              <th scope="col">Repasse ao motorista</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <Fragment key={l.frete.id}>
                {temFrete(l) && <LinhaDoPagamento linha={l} />}
                {estadiaDevida(l.frete) > 0 && <LinhaDaEstadia linha={l} />}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/** A situação, o valor e se ainda falta o Pix, de uma linha da tabela. */
function resumoDaLinha(linha: Linha) {
  const p = linha.pagamento
  return {
    // Contestação que devolveu tudo, num frete sem adiantamento: nada foi para o motorista.
    situacao: SITUACAO[p && p.valorDevolucao >= p.valorTotal ? 'ESTORNADO' : p?.status ?? 'SEM_PIX'],
    valor: valorDoPix(linha),
    taxa: linha.pagamento?.taxa ?? comTaxa(linha.frete.valorAcordado, linha.frete.taxaPercentual)?.taxa ?? 0,
    aPagar: !p || p.status === 'PENDENTE',
  }
}

/** O tempo parado, logo abaixo do frete dele. */
function LinhaDaEstadia({ linha: { frete: f, estadia: e } }: { linha: Linha }) {
  const situacao = SITUACAO[e?.status ?? 'SEM_PIX']
  const pagar = `/empresa/fretes/${f.id}?aba=pagamento`
  const paga = e != null && e.status !== 'PENDENTE'
  return (
    <tr>
      <td>Estadia de {f.coleta.cidade} → {f.entrega.cidade}</td>
      <td className="tabela__data">{e?.pagoEm ? dataCurta(e.pagoEm) : '—'}</td>
      <td className="tabela__num">R$ {reaisCentavos(e?.valor ?? estadiaDevida(f))}</td>
      <td><Etiqueta tom={situacao.tom}>{situacao.rotulo}</Etiqueta></td>
      <td className="tabela__sub">
        {!paga ? <Link to={pagar} className="pagamentos-e__pagar">Pagar a estadia</Link> : e.repassadoEm ? `Tudo repassado em ${dataCurta(e.repassadoEm)}` : 'A caminho do motorista'}
      </td>
    </tr>
  )
}

function LinhaDoPagamento({ linha }: { linha: Linha }) {
  const { frete: f, pagamento: p } = linha
  const { situacao, valor, taxa, aPagar } = resumoDaLinha(linha)
  return (
    <tr>
      <td>
        <div className="tabela__rota-cel">
          <Link to={`/empresa/fretes/${f.id}${aPagar ? '?aba=pagamento' : ''}`} className="tabela__rota">
            {f.coleta.cidade}/{f.coleta.uf} → {f.entrega.cidade}/{f.entrega.uf}
          </Link>
          {f.distanciaKm != null && <Km km={f.distanciaKm} />}
        </div>
      </td>
      <td className="tabela__data">{p?.pagoEm ? dataCurta(p.pagoEm) : '—'}</td>
      <td className="tabela__num">
        {valor != null ? `R$ ${reaisCentavos(valor)}` : '—'}
        {taxa > 0 && <span className="tabela__sub pagamentos-e__taxa">com taxa de&nbsp;R$&nbsp;{reaisCentavos(taxa)}</span>}
      </td>
      <td><Etiqueta tom={situacao.tom}>{situacao.rotulo}</Etiqueta></td>
      <td className="tabela__sub">{aPagar ? <Link to={`/empresa/fretes/${f.id}?aba=pagamento`} className="pagamentos-e__pagar">Pagar o Pix</Link> : repasse(linha)}</td>
    </tr>
  )
}

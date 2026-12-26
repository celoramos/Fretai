import { motion } from 'motion/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, comoProblema } from '../../api/cliente'
import { buscarEstadia } from '../../api/estadia'
import type { CobrancaEstadia, Frete, Pagamento, Pagina, Proposta } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { CabecalhoPagina } from '../../components/CabecalhoPagina'
import { Valor } from '../../components/Dinheiro'
import { CenaVazia } from '../../components/Estrada'
import { ErroCarga, Esqueleto, Vazio } from '../../components/ui'
import { tituloDoFrete } from '../../compatibilidade'
import { contratante, diaDaSemana, diaMes, quilometros, reais } from '../../formato'
import { useComputador } from '../../largura'
import { item, lista } from '../../movimento'
import { recebidoNoMes } from '../../recebimentos'
import { pixGarantido, situacaoParaMotorista } from '../../situacao'
import { useTitulo } from '../../useTitulo'

const ABAS = [
  { id: 'andamento', rotulo: 'Em andamento' },
  { id: 'propostas', rotulo: 'Propostas' },
  { id: 'concluidos', rotulo: 'Concluídos' },
] as const
type Aba = (typeof ABAS)[number]['id']
type Dados = { propostas: Proposta[]; fretes: Record<string, Frete>; pagamentos: Pagamento[]; estadias: CobrancaEstadia[] }

function abaDe(p: Proposta, f: Frete | undefined): Aba {
  if (p.status !== 'ACEITA') return 'propostas'
  return f && (f.status === 'PAGO' || f.status === 'CANCELADO') ? 'concluidos' : 'andamento'
}

/** Pessoa física fala em bairro; empresa, em cidade. */
const pontas = (f: Frete) => (f.cliente
  ? [f.coleta.bairro ?? f.coleta.cidade, f.entrega.bairro ?? f.entrega.cidade]
  : [f.coleta.cidade, f.entrega.cidade])

/*
 * Meus fretes, como no canvas: o dinheiro em cima (a receber e recebido no mês), e as três abas com o
 * total de cada uma. Em andamento e concluídos levam ao frete; a proposta aberta pode ser retirada aqui.
 */
export function MeusFretes() {
  useTitulo('Meus fretes')
  const computador = useComputador()
  const [params, setParams] = useSearchParams()
  const aba = ABAS.find((a) => a.id === params.get('aba'))?.id ?? 'andamento'

  const [estado, recarregar] = useRecurso(async (): Promise<Dados> => {
    const pagina = await api<Pagina<Proposta>>('GET', '/api/propostas/minhas?size=100')
    const ids = [...new Set(pagina.content.map((p) => p.freteId))]
    // Cobrança só existe para frete fechado: das propostas aceitas. Sem cobrança ainda, a API responde 404.
    const fechados = [...new Set(pagina.content.filter((p) => p.status === 'ACEITA').map((p) => p.freteId))]
    const [fretes, pagamentos] = await Promise.all([
      Promise.all(ids.map((id) => api<Frete>('GET', `/api/fretes/${id}`).catch(() => null))),
      Promise.all(fechados.map((id) => api<Pagamento>('GET', `/api/fretes/${id}/pagamento`).catch(() => null))),
    ])
    const meus = fretes.filter((f): f is Frete => f != null && fechados.includes(f.id))
    const estadias = await Promise.all(meus.map((f) => buscarEstadia(f).catch(() => null)))
    return {
      // Propostas recusadas ou retiradas não pedem nada: ficam fora das abas.
      propostas: pagina.content.filter((p) => p.status === 'ENVIADA' || p.status === 'ACEITA'),
      fretes: Object.fromEntries(fretes.filter((f): f is Frete => f != null).map((f) => [f.id, f])),
      pagamentos: pagamentos.filter((p): p is Pagamento => p != null),
      estadias: estadias.filter((e): e is CobrancaEstadia => e != null),
    }
  }, [])

  const dados = estado.fase === 'pronto' ? estado.dados : null
  const contagem = (a: Aba) => dados?.propostas.filter((p) => abaDe(p, dados.fretes[p.freteId]) === a).length

  return (
    <div className="meus-m">
      {computador ? <h1 className="titulo-pagina meus-m__titulo">Meus fretes</h1> : <CabecalhoPagina titulo="Meus fretes" />}
      {dados && <SeuDinheiro dados={dados} />}
      <div className="busca-m__raios meus-m__abas" role="group" aria-label="Mostrar">
        {ABAS.map((a) => (
          <button key={a.id} type="button" className="busca-m__raio" aria-pressed={aba === a.id} onClick={() => setParams({ aba: a.id }, { replace: true })}>
            {a.rotulo}{contagem(a.id) != null && ` (${contagem(a.id)})`}
          </button>
        ))}
      </div>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <><Esqueleto linhas={2} /><Esqueleto linhas={2} /></>}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {dados && <Lista itens={dados.propostas.filter((p) => abaDe(p, dados.fretes[p.freteId]) === aba)} dados={dados} aba={aba} aoMudar={recarregar} />}
    </div>
  )
}

/**
 * O dinheiro: quanto está guardado esperando por ele e quanto caiu neste mês. É a pergunta que o motorista
 * faz antes de abrir qualquer frete. Verde só no dinheiro garantido ou pago, como no resto. "Recebido no
 * mês" bate com o total do mês no Extrato: os dois somam as parcelas pela data em que saíram.
 */
function SeuDinheiro({ dados }: { dados: Dados }) {
  let aReceber = 0
  let parado = 0
  for (const p of dados.pagamentos) {
    if (p.status === 'RETIDO') aReceber += p.valorAdiantamento + p.valorSaldo
    if (p.status === 'ADIANTAMENTO_LIBERADO') {
      if (p.saldoBloqueado) parado += p.valorSaldo
      else aReceber += p.valorSaldo
    }
  }
  // A estadia só conta aqui depois de paga: antes disso ninguém guardou o dinheiro.
  for (const e of dados.estadias) if (e.status === 'RETIDO') aReceber += e.valor
  const [agora] = useState(() => new Date())
  // A mesma conta do Extrato: adiantamento, saldo e estadia, cada um no mês em que caiu.
  const noMes = recebidoNoMes(dados.pagamentos, agora, dados.estadias)
  const mes = agora.toLocaleDateString('pt-BR', { month: 'long' })
  return (
    <section className="meus-m__dinheiro" aria-label="Seu dinheiro">
      <div className="meus-m__parte">
        <span className="meus-m__rotulo meus-m__rotulo--garantido">A receber</span>
        <Valor valor={aReceber} tamanho="grande" />
        <span className="meus-m__nota">guardado, sai depois da entrega</span>
      </div>
      <div className="meus-m__parte">
        <span className="meus-m__rotulo">Recebido em {mes}</span>
        <Valor valor={noMes.total} tamanho="grande" />
        <span className="meus-m__nota">{noMes.fretes === 0 ? 'nada caiu ainda neste mês' : noMes.fretes === 1 ? 'de 1 frete' : `de ${noMes.fretes} fretes`}</span>
      </div>
      {parado > 0 && <p className="dinheiro__parado">R$&nbsp;{reais(parado)} parados por contestação da entrega, até a análise.</p>}
      <Link to="/motorista/extrato" className="meus-m__extrato">Ver extrato</Link>
    </section>
  )
}

/** O que falta em cada aba: a estrada sem caminhão, a carga que ainda não saiu, a entrega que ainda não chegou. */
const SEM_NADA = {
  andamento: { titulo: 'Nenhuma viagem fechada agora.', texto: 'Quando aceitarem uma proposta sua, a viagem aparece aqui.', cena: <CenaVazia coleta="doca" entrega="doca" /> },
  propostas: { titulo: 'Nenhuma proposta esperando resposta.', texto: 'As que você mandar ficam aqui até quem contrata decidir.', cena: <CenaVazia coleta="doca" /> },
  concluidos: { titulo: 'Nenhum frete concluído ainda.', texto: 'Os fretes pagos e os cancelados ficam aqui.', cena: <CenaVazia entrega="doca" /> },
}

function Lista({ itens, dados, aba, aoMudar }: { itens: Proposta[]; dados: Dados; aba: Aba; aoMudar: () => void }) {
  const { fretes } = dados
  if (itens.length === 0) {
    const { titulo, texto, cena } = SEM_NADA[aba]
    return <Vazio titulo={titulo} cena={cena} acao={<Link to="/motorista" className="botao botao--primario">Procurar fretes</Link>}>{texto}</Vazio>
  }
  if (aba === 'concluidos') return <Concluidos itens={itens} fretes={fretes} />
  return (
    <motion.ul key={aba} className="meus-m__lista" variants={lista} initial="oculta" animate="visivel">
      {itens.map((p) => {
        const f = fretes[p.freteId]
        if (!f) return null
        const [origem, destino] = pontas(f)
        if (aba === 'propostas') return <PropostaAberta key={p.id} proposta={p} frete={f} aoMudar={aoMudar} />
        const pagamento = dados.pagamentos.find((x) => x.freteId === f.id)
        const guardado = f.status === 'ACEITO' && pixGarantido(pagamento)
        return (
          <motion.li key={p.id} variants={item}>
            <Link to={`/motorista/fretes/${f.id}`} className="meus-m__cartao">
              <span className="card-m__topo"><strong className="card-m__titulo">{tituloDoFrete(f)}</strong><Valor valor={p.valor} tamanho="grande" /></span>
              <span className="card-m__rota"><span>{origem}</span>{f.distanciaKm != null && <span className="km">{quilometros(f.distanciaKm)}</span>}<span>{destino}</span></span>
              <span className="card-m__fim"><span className={guardado ? 'meus-m__situacao meus-m__situacao--garantido' : 'meus-m__situacao'}>{situacaoParaMotorista(f.status, pagamento)}</span><span>{diaDaSemana(f.dataColeta)}</span></span>
            </Link>
          </motion.li>
        )
      })}
    </motion.ul>
  )
}

/**
 * Os fretes que terminaram, pagos ou cancelados. No celular, uma linha por frete; no computador, a tabela do
 * canvas, com o cabeçalho (que é só visual: cada linha já diz tudo para quem ouve). A data é a do desfecho:
 * quando o saldo caiu ou quando o frete foi cancelado.
 */
function Concluidos({ itens, fretes }: { itens: Proposta[]; fretes: Record<string, Frete> }) {
  return (
    <div className="meus-m__tabela">
      <div className="meus-m__cabeca" aria-hidden="true"><span>Frete</span><span>Rota</span><span>Data</span><span>Valor</span><span>Situação</span></div>
      <motion.ul className="meus-m__lista meus-m__lista--tabela" variants={lista} initial="oculta" animate="visivel">
        {itens.map((p) => {
          const f = fretes[p.freteId]
          if (!f) return null
          const [origem, destino] = pontas(f)
          const pago = f.status === 'PAGO'
          const data = diaMes(f.pagoEm ?? f.concluidoEm ?? f.dataColeta)
          return (
            <motion.li key={p.id} variants={item}>
              <Link to={`/motorista/fretes/${f.id}`} className="meus-m__linha">
                <strong className="meus-m__frete">{tituloDoFrete(f)}</strong>
                <span className="meus-m__rota">{origem} → {destino}<span className="meus-m__data-celular"> · {data}</span></span>
                <span className="meus-m__data">{data}</span>
                <strong className="meus-m__valor">R$&nbsp;{reais(p.valor)}</strong>
                <span className={pago ? 'meus-m__desfecho meus-m__desfecho--pago' : 'meus-m__desfecho'}>{pago ? 'Pago' : 'Cancelado'}</span>
              </Link>
            </motion.li>
          )
        })}
      </motion.ul>
    </div>
  )
}

/** A proposta esperando resposta, com retirar (que pede confirmação). */
function PropostaAberta({ proposta, frete, aoMudar }: { proposta: Proposta; frete: Frete; aoMudar: () => void }) {
  const [fase, setFase] = useState<'parado' | 'confirmar' | 'enviando'>('parado')
  const [erro, setErro] = useState<string | null>(null)
  const [origem, destino] = pontas(frete)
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
    <motion.li variants={item} className="meus-m__cartao">
      <span className="card-m__topo"><Link to={`/motorista/fretes/${frete.id}`} className="card-m__titulo">{tituloDoFrete(frete)}</Link><span className="card-m__meta">{diaDaSemana(frete.dataColeta)}</span></span>
      <span className="card-m__meta">{origem} → {destino}{frete.distanciaKm != null ? ` · ${quilometros(frete.distanciaKm)}` : ''}</span>
      <p className="meus-m__propos">Você propôs R$&nbsp;{reais(proposta.valor)} · {contratante(frete).quem} decide</p>
      {erro && <p className="campo__erro" role="alert">{erro}</p>}
      {fase === 'confirmar' ? (
        <div className="frete-c__acoes">
          <button type="button" className="botao botao--perigo" onClick={retirar}>Sim, retirar</button>
          <button type="button" className="botao botao--fantasma" onClick={() => setFase('parado')}>Manter</button>
        </div>
      ) : (
        <button type="button" className="botao botao--secundario botao--largo" disabled={fase === 'enviando'} onClick={() => setFase('confirmar')}>
          {fase === 'enviando' ? 'Retirando…' : 'Retirar proposta'}
        </button>
      )}
    </motion.li>
  )
}

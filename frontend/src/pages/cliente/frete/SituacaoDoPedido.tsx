import { Link } from 'react-router-dom'
import type { Frete, PerfilMotorista, Proposta } from '../../../api/tipos'
import type { Recurso } from '../../../api/useRecurso'
import { LinhaDaTaxa } from '../../../components/LinhaDaTaxa'
import { reais } from '../../../formato'
import { comTaxa } from '../../../taxa'
import { Motorista } from './Motorista'

const primeiro = (nome: string) => nome.split(' ')[0]
const brl = (v: number) => `R$ ${reais(v)}`

type Perfis = Record<string, PerfilMotorista>

/** Onde o pedido está antes do Pix: cancelado, procurando motorista, motorista que aceitou ou propostas de outro valor. */
export function SituacaoDoPedido({ frete, perfis, propostasEstado, propostas, ocupado, pagar, aceitar, recusar }: {
  frete: Frete
  perfis: Perfis
  propostasEstado: Recurso<Proposta[]>
  propostas: Proposta[]
  ocupado: string | null
  pagar: () => void
  aceitar: (p: Proposta) => void
  recusar: (p: Proposta) => void
}) {
  const quem = frete.motorista
  if (frete.status === 'CANCELADO') return <PedidoCancelado frete={frete} />
  if (frete.status === 'PUBLICADO') return <Procurando />
  if (frete.status === 'ACEITO' && quem) return <MotoristaAceitou frete={frete} quem={quem} perfil={perfis[quem.id]} ocupado={ocupado} pagar={pagar} />
  if (frete.status === 'PROPOSTA_ENVIADA') {
    return <PropostasDeOutroValor frete={frete} perfis={perfis} propostasEstado={propostasEstado} propostas={propostas} ocupado={ocupado} aceitar={aceitar} recusar={recusar} />
  }
  return null
}

function PedidoCancelado({ frete }: { frete: Frete }) {
  return (
    <section className="frete-c__cartao" role="status" aria-labelledby="t-cancelado">
      <span className="frete-c__estado frete-c__estado--neutro"><span className="andamento__ponto" aria-hidden="true" />Pedido cancelado</span>
      <h2 id="t-cancelado">Nenhum valor foi cobrado</h2>
      <p className="frete-c__texto">Os motoristas não veem mais esse pedido, e quem tinha aceitado ou mandado proposta foi avisado.</p>
      {frete.motivoCancelamento && <p className="frete-c__texto">Motivo: {frete.motivoCancelamento}</p>}
      <div className="frete-c__acoes">
        <Link to="/cliente/fretes/novo" className="botao botao--primario">Fazer outro pedido</Link>
        <Link to="/cliente" className="botao botao--secundario">Voltar ao início</Link>
      </div>
    </section>
  )
}

function Procurando() {
  return (
    <section className="frete-c__cartao" aria-label="Procurando motorista">
      <span className="frete-c__estado frete-c__estado--info"><span className="andamento__ponto" aria-hidden="true" />Procurando motorista</span>
      <p className="frete-c__texto">Avisamos quem tem van ou caminhão perto da coleta. Você recebe uma notificação quando alguém aceitar ou mandar outro valor.</p>
    </section>
  )
}

function MotoristaAceitou({ frete, quem, perfil, ocupado, pagar }: { frete: Frete; quem: NonNullable<Frete['motorista']>; perfil?: PerfilMotorista; ocupado: string | null; pagar: () => void }) {
  const valor = frete.valorAcordado ?? frete.valorTotal ?? frete.valor
  const noPix = comTaxa(valor, frete.taxaPercentual)?.total ?? valor
  return (
    <section className="frete-c__cartao" aria-labelledby="t-achou">
      <span className="frete-c__estado frete-c__estado--garantido"><span className="andamento__ponto" aria-hidden="true" />Motorista encontrado</span>
      <h2 id="t-achou">{primeiro(quem.nome)} aceitou {valor != null ? `seus ${brl(valor)}` : 'o frete'}</h2>
      <Motorista nome={quem.nome} perfil={perfil} veiculo={frete.veiculo} documentos />
      <LinhaDaTaxa valor={valor} percentual={frete.taxaPercentual} className="frete-c__texto" />
      <button type="button" className="botao botao--primario botao--largo" onClick={pagar} disabled={ocupado === 'pagar'}>
        {ocupado === 'pagar' ? 'Gerando o Pix…' : `Pagar ${noPix != null ? brl(noPix) : ''} com Pix`}
      </button>
      <p className="frete-c__texto frete-c__texto--menor">O dinheiro fica guardado até a entrega. {primeiro(quem.nome)} só sai para a coleta quando vê o pagamento garantido.</p>
    </section>
  )
}

function PropostasDeOutroValor({ frete, perfis, propostasEstado, propostas, ocupado, aceitar, recusar }: {
  frete: Frete; perfis: Perfis; propostasEstado: Recurso<Proposta[]>; propostas: Proposta[]; ocupado: string | null; aceitar: (p: Proposta) => void; recusar: (p: Proposta) => void
}) {
  return (
    <section className="frete-c__propostas" aria-labelledby="t-prop">
      <h2 id="t-prop">Propostas de outro valor</h2>
      <p className="frete-c__texto">{frete.valorTotal != null ? `Ninguém aceitou ${brl(frete.valorTotal)} ainda.` : 'Ninguém aceitou ainda.'} Você pode fechar com uma proposta ou esperar.</p>
      {propostasEstado.fase === 'pronto' && propostas.length === 0 && <p className="frete-c__texto">Você recusou todas. Novas propostas aparecem aqui.</p>}
      <div className="frete-c__lista">
        {propostas.map((p) => <PropostaDeOutroValor key={p.id} p={p} taxaPercentual={frete.taxaPercentual} perfil={perfis[p.motorista.id]} ocupado={ocupado} aceitar={aceitar} recusar={recusar} />)}
      </div>
    </section>
  )
}

function PropostaDeOutroValor({ p, taxaPercentual, perfil, ocupado, aceitar, recusar }: {
  p: Proposta; taxaPercentual: number | null; perfil?: PerfilMotorista; ocupado: string | null; aceitar: (p: Proposta) => void; recusar: (p: Proposta) => void
}) {
  return (
    <article className="proposta-c">
      <div className="proposta-c__topo">
        <Motorista nome={p.motorista.nome} perfil={perfil} veiculo={p.veiculo} />
        <strong className="proposta-c__valor">{brl(p.valor)}</strong>
      </div>
      {p.observacao && <p className="frete-c__texto frete-c__texto--menor">{p.observacao}</p>}
      <LinhaDaTaxa valor={p.valor} percentual={taxaPercentual} className="frete-c__texto frete-c__texto--menor" />
      <div className="proposta-c__acoes">
        <button type="button" className="botao botao--primario" onClick={() => aceitar(p)} disabled={ocupado != null}>
          {ocupado === `aceitar-${p.id}` ? 'Aceitando…' : `Aceitar ${brl(p.valor)}`}
        </button>
        <button type="button" className="botao botao--secundario" onClick={() => recusar(p)} disabled={ocupado != null}>Recusar</button>
      </div>
    </article>
  )
}

import type { CSSProperties, ReactNode } from 'react'
import { api } from '../../api/cliente'
import type { Frete, PerfilMotorista, Proposta, VeiculoResumo } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { Valor } from '../../components/Dinheiro'
import { Veiculo } from '../../components/Frota'
import { Esqueleto, Etiqueta, Placa, Vazio } from '../../components/ui'
import { contar, dataCurta, reais, STATUS_PROPOSTA } from '../../formato'
import { desenhoDoVeiculo, modeloDe, nomeDoVeiculo } from '../../frota/veiculos'
import { useComputador } from '../../largura'
import { compararPropostas, documentosDe, type PropostaComparada } from '../../propostas'
import { RespostaDaProposta } from './RespostaDaProposta'

/** As propostas abertas, para comparar linha por linha e responder; embaixo, as que já tiveram resposta. */
export function Comparador({ frete, propostas, aoMudar }: { frete: Frete; propostas: Proposta[]; aoMudar: () => void }) {
  const abertas = propostas.filter((p) => p.status === 'ENVIADA')
  const respondidas = propostas.filter((p) => p.status !== 'ENVIADA')
  if (propostas.length === 0) {
    return <Vazio titulo="Nenhuma proposta ainda.">Motoristas no raio da coleta já recebem o aviso deste frete.</Vazio>
  }
  return (
    <>
      {abertas.length > 0 && <Abertas frete={frete} abertas={abertas} aoMudar={aoMudar} />}
      {respondidas.length > 0 && <Respondidas propostas={respondidas} />}
    </>
  )
}

type PropsDaComparacao = { frete: Frete; comparadas: PropostaComparada[]; aoMudar: () => void }

function Abertas({ frete, abertas, aoMudar }: { frete: Frete; abertas: Proposta[]; aoMudar: () => void }) {
  const computador = useComputador()
  // Um perfil que falha não derruba a comparação: a proposta aparece sem nota e sem documentos.
  const [perfis] = useRecurso(async () => {
    const ids = [...new Set(abertas.map((p) => p.motorista.id))]
    const lista = await Promise.all(ids.map((id) => api<PerfilMotorista>('GET', `/api/motoristas/${id}/perfil`).catch(() => null)))
    return Object.fromEntries(lista.filter((p): p is PerfilMotorista => p != null).map((p) => [p.id, p]))
  }, [abertas.map((p) => p.id).join()])

  // Sem os perfis não se sabe quem pode fechar, e é isso que decide a ordem: a comparação espera, em vez de trocar de lugar.
  if (perfis.fase !== 'pronto') return <div className="reserva-comparador">{perfis.fase === 'carregando' && perfis.mostrarEsqueleto && <Esqueleto linhas={6} />}</div>
  const comparadas = compararPropostas(frete, abertas, perfis.dados)
  return computador ? <Tabela frete={frete} comparadas={comparadas} aoMudar={aoMudar} /> : <Lista frete={frete} comparadas={comparadas} aoMudar={aoMudar} />
}

/** No computador, uma linha por assunto e uma coluna por motorista: o olho compara na horizontal. */
function Tabela({ frete, comparadas, aoMudar }: PropsDaComparacao) {
  const linhas: { rotulo: string; celula: (c: PropostaComparada) => ReactNode }[] = [
    { rotulo: 'Caminhão', celula: (c) => <Caminhao veiculo={c.proposta.veiculo} /> },
    { rotulo: 'Valor', celula: (c) => <ValorProposto comparada={c} piso={frete.preco?.pisoMinimo} /> },
    { rotulo: 'Na saída', celula: ({ proposta: p }) => <>R$&nbsp;{reais(p.valorAdiantamento)} <span className="detalhe">({p.adiantamentoPercentual}%)</span></> },
    { rotulo: 'Na entrega', celula: ({ proposta: p }) => <>R$&nbsp;{reais(p.valor - p.valorAdiantamento)}</> },
    { rotulo: 'Entrega até', celula: ({ proposta: p }) => (p.prazoEntrega ? dataCurta(p.prazoEntrega) : 'Sem prazo') },
    { rotulo: 'Documentos', celula: (c) => <Documentos perfil={c.perfil} /> },
  ]
  if (comparadas.some((c) => c.proposta.observacao)) linhas.push({ rotulo: 'Recado', celula: (c) => c.proposta.observacao ?? '' })
  return (
    <div className="tabela-rolagem cartao">
      <table className="comparador" style={{ '--propostas': comparadas.length, '--maior': maiorVeiculo(comparadas) } as CSSProperties}>
        <caption className="visualmente-oculto">Propostas dos motoristas, uma por coluna</caption>
        <thead>
          <tr>
            <td />
            {comparadas.map((c) => <th key={c.proposta.id} scope="col"><Motorista comparada={c} /></th>)}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.rotulo}>
              <th scope="row">{l.rotulo}</th>
              {comparadas.map((c) => <td key={c.proposta.id}>{l.celula(c)}</td>)}
            </tr>
          ))}
          <tr>
            <th scope="row"><span className="visualmente-oculto">Resposta</span></th>
            {comparadas.map((c) => <td key={c.proposta.id}><RespostaDaProposta comparada={c} taxaPercentual={frete.taxaPercentual} aoMudar={aoMudar} /></td>)}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/** No celular não cabem duas colunas: uma proposta embaixo da outra, na mesma ordem, com o nome e o valor em cima. */
function Lista({ frete, comparadas, aoMudar }: PropsDaComparacao) {
  return (
    <ul className="lista-linhas cartao propostas-l" style={{ '--maior': maiorVeiculo(comparadas) } as CSSProperties}>
      {comparadas.map((c) => {
        const { proposta: p } = c
        return (
          <li key={p.id} className="propostas-l__item">
            <h3 className="propostas-l__motorista"><Motorista comparada={c} /></h3>
            <ValorProposto comparada={c} piso={frete.preco?.pisoMinimo} />
            <Caminhao veiculo={p.veiculo} />
            <p>
              R$&nbsp;{reais(p.valorAdiantamento)} na saída, R$&nbsp;{reais(p.valor - p.valorAdiantamento)} na entrega{p.prazoEntrega && `, até ${dataCurta(p.prazoEntrega)}`}
            </p>
            <p><Documentos perfil={c.perfil} /></p>
            {p.observacao && <p>Recado: {p.observacao}</p>}
            <RespostaDaProposta comparada={c} taxaPercentual={frete.taxaPercentual} aoMudar={aoMudar} />
          </li>
        )
      })}
    </ul>
  )
}

/** O comprimento do maior caminhão da comparação, em decímetros: ele ocupa a coluna, e os outros seguem a mesma escala. */
const maiorVeiculo = (comparadas: PropostaComparada[]) =>
  Math.max(1, ...comparadas.map((c) => (c.proposta.veiculo ? desenhoDoVeiculo(modeloDe(c.proposta.veiculo)).largura + 4 : 0)))

function Motorista({ comparada: { proposta, perfil, destaques } }: { comparada: PropostaComparada }) {
  return (
    <>
      <span className="comparador__nome">{proposta.motorista.nome}</span>
      <span className="comparador__nota">
        {perfil && (perfil.mediaNotas != null
          ? `Nota ${perfil.mediaNotas.toFixed(1).replace('.', ',')} em ${contar(perfil.fretesConcluidos, 'frete', 'fretes')}`
          : `Sem avaliações, ${contar(perfil.fretesConcluidos, 'frete', 'fretes')}`)}
      </span>
      {destaques.length > 0 && <span className="comparador__destaque">{destaques.join(' e ').replace(/ e M/, ' e m')}</span>}
    </>
  )
}

function Caminhao({ veiculo }: { veiculo: VeiculoResumo | null }) {
  if (!veiculo) return <span className="detalhe">Não informado</span>
  const modelo = modeloDe(veiculo)
  return (
    <div className="comparador__caminhao">
      <Veiculo modelo={modelo} />
      <span>{nomeDoVeiculo(modelo)}{veiculo.numeroEixos != null && `, ${veiculo.numeroEixos} eixos`}{veiculo.rastreador && ', com rastreador'}</span>
      <Placa placa={veiculo.placa} />
    </div>
  )
}

function ValorProposto({ comparada: { proposta, diferenca }, piso }: { comparada: PropostaComparada; piso?: number | null }) {
  return (
    <div className="comparador__valor">
      <Valor valor={proposta.valor} tamanho="grande" />
      {diferenca && <span className="detalhe">{diferenca}</span>}
      {piso != null && proposta.valor < piso && <span className="comparador__alerta">abaixo do piso ANTT</span>}
    </div>
  )
}

function Documentos({ perfil }: { perfil?: PerfilMotorista }) {
  if (!perfil) return <span className="detalhe">Não deu para consultar</span>
  const { texto, falta } = documentosDe(perfil)
  return <span className={falta ? 'comparador__alerta' : undefined}>{texto}</span>
}

function Respondidas({ propostas }: { propostas: Proposta[] }) {
  return (
    <section className="respondidas cartao" aria-labelledby="respondidas">
      <h2 id="respondidas" className="bloco__titulo">Respondidas</h2>
      <ul className="lista-linhas">
        {propostas.map((p) => (
          <li key={p.id} className="linha-respondida">
            <span>{p.motorista.nome}</span>
            <span className="tabela__num">R$&nbsp;{reais(p.valor)}</span>
            <Etiqueta tom={STATUS_PROPOSTA[p.status].tom}>{STATUS_PROPOSTA[p.status].rotulo}</Etiqueta>
          </li>
        ))}
      </ul>
    </section>
  )
}

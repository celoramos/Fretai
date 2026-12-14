import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import type { Liquidez as Metricas } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { ErroCarga, Esqueleto, Vazio } from '../../components/ui'
import { duracao } from '../../estadia'
import { dataHora, dataCurta, STATUS_FRETE } from '../../formato'
import { useTitulo } from '../../useTitulo'

const PERIODOS = [7, 30, 90] as const
const pct = (t: number | null) => (t == null ? '—' : `${Math.round(t * 100)}%`)

/*
 * Se o mercado está andando: quantos fretes fecham e em quanto tempo, praça por praça, e quais estão parados.
 * Lançar denso numa cidade (Salvador e RMS) só funciona medindo isto toda semana.
 */
export function Liquidez() {
  useTitulo('Liquidez')
  const [params, setParams] = useSearchParams()
  const dias = Number(params.get('dias')) || 30
  const [estado, recarregar] = useRecurso(() => api<Metricas>('GET', `/api/admin/liquidez?dias=${dias}`), [dias])

  return (
    <div className="fila liquidez">
      <header className="fila__cabeca">
        <h1 className="titulo-pagina">Liquidez</h1>
        <p className="detalhe">Fretes publicados nos últimos {dias} dias: quantos fecharam, em quanto tempo e onde. Embaixo, os que estão parados agora.</p>
        <div className="busca-m__raios" role="group" aria-label="Período">
          {PERIODOS.map((d) => <button key={d} type="button" className="busca-m__raio" aria-pressed={dias === d} onClick={() => setParams({ dias: String(d) })}>{d} dias</button>)}
        </div>
      </header>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <><Esqueleto linhas={2} /><Esqueleto linhas={6} /></>}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && <Painel m={estado.dados} />}
    </div>
  )
}

function Painel({ m }: { m: Metricas }) {
  return (
    <>
      <dl className="liquidez__numeros">
        <Numero rotulo="Publicados" valor={String(m.publicados)} detalhe={`${m.aceitos} fecharam`} />
        <Numero rotulo="Taxa de aceite" valor={pct(m.taxaAceite)} detalhe="aceitos ÷ publicados" />
        <Numero rotulo="Até o aceite (mediana)" valor={m.minutosAteAceiteMediana == null ? '—' : duracao(m.minutosAteAceiteMediana)}
          detalhe={m.minutosAteAceiteP90 == null ? 'sem aceite no período' : `9 em 10 em até ${duracao(m.minutosAteAceiteP90)}`} />
        <Numero rotulo="Cancelados sem aceite" valor={String(m.canceladosSemAceite)} detalhe="ninguém pegou ou desistiram" />
      </dl>
      <Pracas m={m} />
      <Travados m={m} />
    </>
  )
}

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe: string }) {
  return (
    <div className="liquidez__numero cartao">
      <dt>{rotulo}</dt>
      <dd className="liquidez__valor">{valor}</dd>
      <dd className="liquidez__detalhe">{detalhe}</dd>
    </div>
  )
}

function Pracas({ m }: { m: Metricas }) {
  if (m.porPraca.length === 0) return <Vazio titulo="Nenhum frete publicado no período." />
  return (
    <section className="bloco" aria-labelledby="t-pracas">
      <h2 id="t-pracas" className="bloco__titulo">Por praça (cidade de coleta)</h2>
      <div className="tabela-rolagem cartao">
        <table className="tabela">
          <thead><tr><th scope="col">Praça</th><th scope="col" className="tabela__num">Publicados</th><th scope="col" className="tabela__num">Aceitos</th><th scope="col" className="tabela__num">Taxa</th></tr></thead>
          <tbody>
            {m.porPraca.map((p) => (
              <tr key={`${p.cidade}/${p.uf}`}>
                <th scope="row">{p.cidade}/{p.uf}</th>
                <td className="tabela__num">{p.publicados}</td>
                <td className="tabela__num">{p.aceitos}</td>
                <td className="tabela__num">{pct(p.taxaAceite)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Travados({ m }: { m: Metricas }) {
  return (
    <section className="bloco" aria-labelledby="t-travados">
      <h2 id="t-travados" className="bloco__titulo">Travados agora ({m.travados.length})</h2>
      {m.travados.length === 0 ? <Vazio titulo="Nenhum frete parado.">Aberto há mais de 24 h, aceito sem sair em 48 h, em trânsito com prazo vencido ou entregue sem o saldo cair em 3 dias: aparece aqui.</Vazio> : (
        <div className="tabela-rolagem cartao">
          <table className="tabela">
            <thead><tr><th scope="col">Rota</th><th scope="col">Situação</th><th scope="col">Por que travou</th><th scope="col">Desde</th></tr></thead>
            <tbody>
              {m.travados.map((t) => (
                <tr key={t.freteId}>
                  <th scope="row">{t.coleta} → {t.entrega}</th>
                  <td>{STATUS_FRETE[t.status].contratante}</td>
                  <td>{t.motivo}</td>
                  <td className="tabela__num">{t.desde ? dataHora(t.desde) : t.prazoEntrega ? `prazo ${dataCurta(t.prazoEntrega)}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

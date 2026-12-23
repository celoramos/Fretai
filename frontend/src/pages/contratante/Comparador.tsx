import { useState } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { Frete, PerfilMotorista, Problema, Proposta } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { Valor } from '../../components/Dinheiro'
import { Aviso, Etiqueta, Placa, Vazio } from '../../components/ui'
import { carroceria, contar, dataCurta, reais, STATUS_PROPOSTA, veiculo } from '../../formato'
import { podeFecharCom } from '../../negociacao'

/** As propostas lado a lado, com os destaques de menor valor e melhor reputação, para aceitar ou recusar. */
export function Comparador({ frete, propostas, aoMudar }: { frete: Frete; propostas: Proposta[]; aoMudar: () => void }) {
  const abertas = propostas.filter((p) => p.status === 'ENVIADA')
  const respondidas = propostas.filter((p) => p.status !== 'ENVIADA')

  const [perfis] = useRecurso(async () => {
    const ids = [...new Set(abertas.map((p) => p.motorista.id))]
    const lista = await Promise.all(ids.map((mid) => api<PerfilMotorista>('GET', `/api/motoristas/${mid}/perfil`).catch(() => null)))
    return Object.fromEntries(lista.filter((p): p is PerfilMotorista => p != null).map((p) => [p.id, p]))
  }, [abertas.map((p) => p.id).join()])
  const mapa = perfis.fase === 'pronto' ? perfis.dados : {}
  // Enquanto o perfil não chega não se sabe quem pode fechar: o botão espera, em vez de aparecer e sumir.
  const conferindo = perfis.fase === 'carregando'

  if (propostas.length === 0) {
    return <Vazio titulo="Nenhuma proposta ainda.">Motoristas no raio da coleta já recebem o aviso deste frete.</Vazio>
  }

  // Destaques só fazem sentido com mais de uma proposta para comparar, e só entre quem pode fechar.
  const comparaveis = abertas.filter((p) => podeFecharCom(frete, mapa[p.motorista.id]))
  const melhorValor = !conferindo && comparaveis.length > 1 ? comparaveis.reduce((a, b) => (b.valor < a.valor ? b : a)).id : null
  const comNota = comparaveis.filter((p) => mapa[p.motorista.id]?.mediaNotas != null)
  const melhorReputacao = comNota.length > 1 ? comNota.reduce((a, b) => ((mapa[b.motorista.id].mediaNotas ?? 0) > (mapa[a.motorista.id].mediaNotas ?? 0) ? b : a)).id : null

  return (
    <>
      {abertas.length > 0 && (
        <div className="comparador">
          {abertas.map((p) => (
            <ColunaProposta key={p.id} frete={frete} proposta={p} perfil={mapa[p.motorista.id]} conferindo={conferindo}
              destaques={[p.id === melhorValor && 'Melhor valor', p.id === melhorReputacao && 'Melhor reputação'].filter(Boolean) as string[]}
              aoMudar={aoMudar} />
          ))}
        </div>
      )}
      {respondidas.length > 0 && (
        <section className="respondidas cartao" aria-labelledby="respondidas">
          <h2 id="respondidas" className="bloco__titulo">Respondidas</h2>
          <ul className="lista-linhas">
            {respondidas.map((p) => (
              <li key={p.id} className="linha-respondida">
                <span>{p.motorista.nome}</span>
                <span className="tabela__num">R$&nbsp;{reais(p.valor)}</span>
                <Etiqueta tom={STATUS_PROPOSTA[p.status].tom}>{STATUS_PROPOSTA[p.status].rotulo}</Etiqueta>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function ColunaProposta({ frete, proposta: p, perfil, conferindo, destaques, aoMudar }: { frete: Frete; proposta: Proposta; perfil?: PerfilMotorista; conferindo: boolean; destaques: string[]; aoMudar: () => void }) {
  const [fase, setFase] = useState<Fase>('parado')
  const [problema, setProblema] = useState<Problema | null>(null)
  const piso = frete.preco?.pisoMinimo

  async function responder(acao: 'aceite' | 'recusa') {
    setFase('enviando')
    setProblema(null)
    try {
      // O caminhão já veio na proposta do motorista; veiculoId só serve quando o motorista aceita contraproposta.
      await api('POST', `/api/propostas/${p.id}/${acao}`)
      aoMudar()
    } catch (e) {
      setProblema(comoProblema(e))
      setFase('parado')
    }
  }

  return (
    <article className="proposta cartao" aria-labelledby={`prop-${p.id}`}>
      <p className="proposta__destaques">{destaques.map((d) => <span key={d} className="proposta__destaque">{d}</span>)}</p>
      <h3 id={`prop-${p.id}`} className="proposta__nome">{p.motorista.nome}</h3>
      <Reputacao perfil={perfil} />
      {perfil && <DocumentosDoMotorista perfil={perfil} freteDeEmpresa={frete.empresa != null} />}

      <div className="proposta__valor">
        <Valor valor={p.valor} tamanho="grande" />
        {piso != null && p.valor < piso && <span className="proposta__abaixo">abaixo do piso</span>}
      </div>

      <FichaDaProposta proposta={p} />
      {p.observacao && <blockquote className="proposta__obs">“{p.observacao}”</blockquote>}

      <AcoesDaProposta proposta={p} podeFechar={podeFecharCom(frete, perfil)} conferindo={conferindo} fase={fase} setFase={setFase} problema={problema} responder={responder} />
    </article>
  )
}

type Fase = 'parado' | 'confirmar-recusa' | 'enviando'

function Reputacao({ perfil }: { perfil?: PerfilMotorista }) {
  return (
    <p className="proposta__reputacao">
      {perfil ? (
        <>
          {perfil.mediaNotas != null ? `★ ${perfil.mediaNotas.toFixed(1).replace('.', ',')}` : 'Sem avaliações'} · {contar(perfil.fretesConcluidos, 'frete', 'fretes')}
        </>
      ) : 'Carregando reputação…'}
    </p>
  )
}

/** No frete de empresa, a habilitação ANTT decide se o aceite passa: aparece antes de ele tentar. */
function DocumentosDoMotorista({ perfil, freteDeEmpresa }: { perfil: PerfilMotorista; freteDeEmpresa: boolean }) {
  return (
    <p className="proposta__docs">
      {['CNH', 'CRLV'].map((d) => (
        <span key={d} className={perfil.documentosVerificados.includes(d) ? 'doc doc--ok' : 'doc'}>
          {d} {perfil.documentosVerificados.includes(d) ? 'verificada' : 'pendente'}
        </span>
      ))}
      {freteDeEmpresa && (
        <span className={perfil.habilitadoAntt ? 'doc doc--ok' : 'doc doc--recusado'}>
          {perfil.habilitadoAntt ? 'Habilitação ANTT completa' : 'Habilitação ANTT pendente'}
        </span>
      )}
    </p>
  )
}

function FichaDaProposta({ proposta: p }: { proposta: Proposta }) {
  return (
    <dl className="ficha ficha--compacta">
      <div><dt>Adiantamento</dt><dd>{p.adiantamentoPercentual}% · R$&nbsp;{reais(p.valorAdiantamento)}</dd></div>
      <div><dt>Na entrega</dt><dd>R$&nbsp;{reais(p.valor - p.valorAdiantamento)}</dd></div>
      {p.prazoEntrega && <div><dt>Entrega até</dt><dd>{dataCurta(p.prazoEntrega)}</dd></div>}
      {p.veiculo && (
        <div>
          <dt>Caminhão</dt>
          <dd className="proposta__caminhao"><Placa placa={p.veiculo.placa} />{veiculo(p.veiculo.tipo)} · {p.veiculo.numeroEixos} eixos · {carroceria(p.veiculo.carroceria)}{p.veiculo.rastreador ? ' · rastreador' : ''}</dd>
        </div>
      )}
    </dl>
  )
}

/**
 * Aceitar ou recusar; a fase fica na coluna, que segue na tela enquanto a resposta vai. Quem ainda não pode fechar
 * não tem o botão de aceitar: a API recusaria, e a empresa ficaria com o erro na mão.
 */
function AcoesDaProposta({ proposta: p, podeFechar, conferindo, fase, setFase, problema, responder }: {
  proposta: Proposta; podeFechar: boolean; conferindo: boolean; fase: Fase; setFase: (fase: Fase) => void; problema: Problema | null; responder: (acao: 'aceite' | 'recusa') => Promise<void>
}) {
  return (
    <div className="proposta__acoes" aria-live="polite">
      {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
      {fase === 'confirmar-recusa' ? (
        <>
          <p className="proposta__confirmar">Recusar a proposta de {p.motorista.nome.split(' ')[0]}? Não dá para desfazer.</p>
          <button type="button" className="botao botao--perigo" onClick={() => responder('recusa')}>Recusar</button>
          <button type="button" className="botao botao--fantasma" onClick={() => setFase('parado')}>Manter</button>
        </>
      ) : (
        <>
          {podeFechar ? (
            <button type="button" className="botao botao--primario" disabled={conferindo || fase === 'enviando'} onClick={() => responder('aceite')}>
              {fase === 'enviando' ? 'Enviando…' : `Aceitar por R$ ${reais(p.valor)}`}
            </button>
          ) : (
            <p className="proposta__nao-fecha">Ainda não dá para fechar: falta a habilitação ANTT, que só o motorista completa. O botão de aceitar aparece aqui quando estiver em dia.</p>
          )}
          <button type="button" className="botao botao--fantasma" disabled={fase === 'enviando'} onClick={() => setFase('confirmar-recusa')}>Recusar</button>
        </>
      )}
    </div>
  )
}

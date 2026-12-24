import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Frete } from '../../../api/tipos'
import { linkWhatsApp } from '../../../whatsapp'
import { type Dados, nomeCurto } from './dados'
import { MinhaProposta, Negociar } from './Negociar'
import { SaidaComRosto } from './SaidaComRosto'
import type { Viagem } from './viagem'

const LARGO = 'botao botao--primario botao--largo'

/**
 * O painel preso embaixo no celular (ao lado, no computador): um botão, o próximo passo, e uma linha de ajuda. O que
 * está acontecendo é dito no corpo da página (Situacao.tsx). Sem nada a fazer, devolve null e a página não abre espaço.
 */
export function Acoes({ dados, aberto, viagem, aoMudar }: { dados: Dados; aberto: boolean; viagem: Viagem; aoMudar: () => void }) {
  const { frete } = dados
  if (viagem.passo) {
    if (!viagem.passo.acao) return null
    // O erro ocupa o lugar da ajuda: o painel não cresce com as duas.
    const falhou = (viagem.chegada.erro && !viagem.chegada.pulou) || viagem.inicio.erro
    return <Painel ajuda={falhou ? null : viagem.passo.ajuda}><Proximo dados={dados} viagem={viagem} aoMudar={aoMudar} /></Painel>
  }
  if (!aberto || viagem.desistencia.desistiu) return <Painel><Link to="/motorista" className={LARGO}>Ver outros fretes</Link></Painel>
  if (dados.minha) return <MinhaProposta proposta={dados.minha} frete={frete} aoMudar={aoMudar} />
  if (!dados.impedimento) return <Negociar frete={frete} aoMudar={aoMudar} />
  return dados.impedimento.acao ? <Painel><Link to={dados.impedimento.para} className={LARGO}>{dados.impedimento.acao}</Link></Painel> : null
}

export function Painel({ ajuda, children }: { ajuda?: ReactNode; children: ReactNode }) {
  return (
    <aside className="frete-m__acoes" aria-label="O que fazer">
      {children}
      {ajuda && <p className="frete-m__ajuda">{ajuda}</p>}
    </aside>
  )
}

export const Falha = ({ children }: { children: ReactNode }) => <p className="frete-m__ajuda frete-m__ajuda--erro" role="alert">{children}</p>

function Proximo({ dados: { frete, contato }, viagem, aoMudar }: { dados: Dados; viagem: Viagem; aoMudar: () => void }) {
  switch (viagem.passo?.acao) {
    case 'conversar':
      return contato && <a className="botao botao--secundario botao--largo" href={linkWhatsApp(contato.telefone)} target="_blank" rel="noreferrer">Chamar {nomeCurto(frete)} no WhatsApp</a>
    case 'chegar': return <Chegar frete={frete} chegada={viagem.chegada} />
    case 'sair': return <Sair frete={frete} inicio={viagem.inicio} aoMudar={aoMudar} />
    case 'registrar': return <Link to={`/motorista/fretes/${frete.id}/entrega`} className={LARGO}>Registrar entrega</Link>
    default: return <a href="#volta" className={LARGO}>Ver fretes de volta</a>
  }
}

function Chegar({ frete, chegada: { marcando, erro, marcar, pular } }: { frete: Frete; chegada: Viagem['chegada'] }) {
  if (erro) {
    return (
      <>
        <div className="frete-m__par">
          <button type="button" className="botao botao--primario" onClick={marcar}>Tentar de novo</button>
          <button type="button" className="botao botao--secundario" onClick={pular}>Seguir sem marcar</button>
        </div>
        <Falha>{erro}</Falha>
      </>
    )
  }
  return (
    <button type="button" className={LARGO} onClick={marcar} disabled={marcando}>
      {marcando ? 'Pegando a localização…' : `Cheguei na ${frete.status === 'ACEITO' ? 'coleta' : 'entrega'}`}
    </button>
  )
}

/** A saída: conferindo o rosto, se o frete pede, ou direto. */
function Sair({ frete, inicio, aoMudar }: { frete: Frete; inicio: Viagem['inicio']; aoMudar: () => void }) {
  if (frete.exigirRostoNaSaida) return <SaidaComRosto freteId={frete.id} nome={nomeCurto(frete)} aoMudar={aoMudar} />
  return (
    <>
      <button type="button" className={LARGO} onClick={inicio.iniciar} disabled={inicio.iniciando}>{inicio.iniciando ? 'Iniciando…' : 'Carreguei, iniciar viagem'}</button>
      {inicio.erro && <Falha>{inicio.erro}</Falha>}
    </>
  )
}

/*
 * O que a estrada mostra em cada momento do frete: onde está o caminhão, onde está o dinheiro e quando cada coisa
 * aconteceu. Só conta o que a API sabe. Ela não informa a posição do caminhão, então ele tem três lugares fixos
 * (coleta, estrada e entrega) e a tela não finge que rastreia.
 */
import type { EventoFrete, Frete, Pagamento, StatusFrete } from './api/tipos'
import { diaDaSemana, diaMes, horaMinuto } from './formato.ts'
import { pixGarantido } from './situacao.ts'

export type Etapa = 'aberto' | 'sem-pix' | 'guardado' | 'na-estrada' | 'entregue' | 'contestado' | 'pago' | 'cancelado'
export type Visao = 'motorista' | 'contratante'

const ETAPA: Record<Exclude<StatusFrete, 'ACEITO' | 'ENTREGUE'>, Etapa> = {
  PUBLICADO: 'aberto', PROPOSTA_ENVIADA: 'aberto', EM_TRANSITO: 'na-estrada', PAGO: 'pago', CANCELADO: 'cancelado',
}
export function etapaDe(status: StatusFrete, pagamento: Pick<Pagamento, 'status' | 'saldoBloqueado'> | null): Etapa {
  if (status === 'ACEITO') return pixGarantido(pagamento) ? 'guardado' : 'sem-pix'
  if (status === 'ENTREGUE') return pagamento?.saldoBloqueado ? 'contestado' : 'entregue'
  return ETAPA[status]
}

/** O que a estrada lê do frete. A página inicial monta um exemplo com isto, sem data: dia fixo envelhece. */
export type FreteNaEstrada = { dataColeta: string | null } & Pick<Frete,
  'id' | 'status' | 'valorAcordado' | 'coleta' | 'entrega' | 'distanciaKm' | 'distanciaEstimada' | 'prazoEntrega' | 'empresa' | 'veiculo' | 'categoriaVeiculo' | 'veiculosAceitos' | 'carroceriasAceitas'>

export interface Cena {
  /** 0 na coleta, 0.5 na estrada, 1 na entrega. */
  posicao: 0 | 0.5 | 1
  veiculo: 'ausente' | 'vazio' | 'carregando' | 'fechado' | 'descarregado'
}
/** Sem o Pix o caminhão fica fora do quadro: a cena diz "não saia" antes de o texto ser lido. */
const CENAS: Record<Etapa, Cena> = {
  aberto: { posicao: 0, veiculo: 'vazio' }, 'sem-pix': { posicao: 0, veiculo: 'ausente' }, guardado: { posicao: 0, veiculo: 'carregando' },
  'na-estrada': { posicao: 0.5, veiculo: 'fechado' }, entregue: { posicao: 1, veiculo: 'descarregado' }, contestado: { posicao: 1, veiculo: 'vazio' },
  pago: { posicao: 1, veiculo: 'vazio' }, cancelado: { posicao: 0, veiculo: 'ausente' },
}
export const cenaDoFrete = (etapa: Etapa) => CENAS[etapa]

export interface Parte {
  nome: 'Valor fechado' | 'Na saída' | 'Na entrega' | 'Devolvido' | 'Pix devolvido'
  valor: number
  icone: 'cadeado' | 'certo' | 'espera' | 'parado'
  /** Verde só com o dinheiro guardado ou pago (The Cofre Rule). */
  tom: 'garantido' | 'alerta' | 'neutro'
  texto: string
}
type Estado = Pick<Parte, 'icone' | 'tom' | 'texto'>

/** "21/12, às 23h48". */
const quando = (iso: string) => `${diaMes(iso)}, às ${horaMinuto(iso)}`

const ESPERANDO: Estado = { icone: 'espera', tom: 'neutro', texto: 'Esperando o Pix' }
const guardado = (texto: string): Estado => ({ icone: 'cadeado', tom: 'garantido', texto })
const aCaminho = (visao: Visao): Estado => ({ icone: 'espera', tom: 'garantido', texto: visao === 'motorista' ? 'A caminho da sua conta' : 'A caminho do motorista' })
const pago = (em: string | null, visao: Visao): Estado =>
  ({ icone: 'certo', tom: 'garantido', texto: `${visao === 'motorista' ? 'Caiu' : 'Pago'}${em ? ` em ${quando(em)}` : visao === 'motorista' ? ' na sua conta' : ' ao motorista'}` })

function estadoDaSaida(status: StatusFrete, p: Pagamento, visao: Visao): Estado {
  if (!pixGarantido(p)) return ESPERANDO
  if (p.status !== 'RETIDO') return pago(p.adiantamentoLiberadoEm, visao)
  return status === 'ACEITO' ? guardado('Guardado, sai quando carregar') : aCaminho(visao)
}

function estadoDaEntrega(status: StatusFrete, p: Pagamento, visao: Visao, agora: number): Estado {
  if (!pixGarantido(p)) return ESPERANDO
  if (p.status === 'LIBERADO') return pago(p.saldoLiberadoEm, visao)
  if (p.saldoBloqueado) return { icone: 'parado', tom: 'alerta', texto: 'Parado até a decisão' }
  if (status !== 'ENTREGUE' && status !== 'PAGO') return guardado('Guardado, sai na entrega')
  if (!p.saldoLiberavelApos) return guardado('Sai no fim do prazo de contestação')
  return new Date(p.saldoLiberavelApos).getTime() > agora ? guardado(`Sai depois de ${quando(p.saldoLiberavelApos)}`) : aCaminho(visao)
}

const voltou = (em: string | null, visao: Visao) => `Voltou para ${visao === 'motorista' ? 'quem pagou' : 'você'}${em ? ` em ${quando(em)}` : ''}`

/** O que voltou para quem pagou, com a taxa do Fretaí se o frete voltou inteiro. O motorista vê só o frete, que é dele. */
function devolvido(p: Pagamento, visao: Visao) {
  const total = p.status === 'ESTORNADO' ? p.valorCobrado : p.valorDevolucao
  return visao === 'motorista' ? Math.min(total, p.valorTotal) : total
}

/** As partes do dinheiro embaixo da estrada. Somam sempre o total do frete; vazio enquanto ninguém fechou. */
export function dinheiroDaEstrada(frete: Pick<Frete, 'status' | 'valorAcordado'>, p: Pagamento | null, visao: Visao, agora: number): Parte[] {
  if (!p) return frete.status === 'ACEITO' && frete.valorAcordado != null ? [{ nome: 'Valor fechado', valor: frete.valorAcordado, ...ESPERANDO }] : []
  if (p.status === 'ESTORNADO') return [{ nome: 'Pix devolvido', valor: devolvido(p, visao), icone: 'certo', tom: 'neutro', texto: voltou(p.estornadoEm, visao) }]
  if (frete.status === 'CANCELADO') return []
  const partes: Parte[] = []
  if (p.valorAdiantamento > 0) partes.push({ nome: 'Na saída', valor: p.valorAdiantamento, ...estadoDaSaida(frete.status, p, visao) })
  if (p.valorSaldo > 0) partes.push({ nome: 'Na entrega', valor: p.valorSaldo, ...estadoDaEntrega(frete.status, p, visao, agora) })
  if (p.valorDevolucao > 0) {
    partes.push({ nome: 'Devolvido', valor: devolvido(p, visao), icone: p.devolvidoEm ? 'certo' : 'espera', tom: 'neutro',
      texto: p.devolvidoEm ? voltou(p.devolvidoEm, visao) : visao === 'motorista' ? 'Voltando para quem pagou' : 'Voltando para você' })
  }
  return partes
}

/** A linha embaixo de cada cidade: o combinado antes, o que aconteceu depois. Curta, para caber em meia tela de celular. */
export function marcosDaEstrada(frete: { dataColeta: string | null; prazoEntrega: string | null }, eventos: EventoFrete[]): { coleta: string | null; entrega: string | null } {
  const curto = (iso: string) => `${diaMes(iso)}, ${horaMinuto(iso)}`
  const ultimo = (para: StatusFrete) => eventos.filter((e) => e.para === para).at(-1)?.ocorridoEm
  const saiu = ultimo('EM_TRANSITO')
  const chegou = ultimo('ENTREGUE')
  return {
    coleta: saiu ? `Saiu ${curto(saiu)}` : frete.dataColeta ? `Coleta ${diaDaSemana(frete.dataColeta)}` : null,
    entrega: chegou ? `Chegou ${curto(chegou)}` : frete.prazoEntrega ? `Até ${diaDaSemana(frete.prazoEntrega)}` : null,
  }
}

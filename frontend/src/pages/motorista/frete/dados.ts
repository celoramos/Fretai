import { ErroApi, api } from '../../../api/cliente'
import type { Contato, EventoFrete, Frete, Habilitacao, Pagamento, Proposta, SituacaoIdentidade } from '../../../api/tipos'
import { contratante } from '../../../formato'
import { impedimentoParaNegociar, type Impedimento } from '../../../negociacao'

/** Erro de permissão ou ausência vira "não tem": quem não participa do frete não vê histórico nem cobrança. */
export const talvez = <T,>(p: Promise<T>) => p.catch((e) => (e instanceof ErroApi && [403, 404].includes(e.problema.status) ? null : Promise.reject(e)))

/** Quem contratou, como o motorista fala: "Juliana" (pessoa física) ou o nome da empresa. */
export const nomeCurto = (f: Frete) => (f.cliente ? f.cliente.nome.split(' ')[0] : contratante(f).nome)

/** O que a página carrega e a situação e o painel recebem. contato: o WhatsApp de quem contratou, só com o frete fechado. */
export type Dados = { frete: Frete; eventos: EventoFrete[]; pagamento: Pagamento | null; minha: Proposta | null; recusada: Proposta | null; impedimento: Impedimento | null; contato: Contato | null }

/** O que falta para o motorista negociar. Se a consulta falhar, os botões aparecem e quem responde é a API. */
export async function buscarImpedimento(frete: Frete, motoristaId: string): Promise<Impedimento | null> {
  const base = `/api/motoristas/${motoristaId}`
  const [habilitacao, rosto] = await Promise.all([
    api<Habilitacao>('GET', `${base}/habilitacao`).catch(() => null),
    api<SituacaoIdentidade>('GET', `${base}/identidade`).catch(() => null),
  ])
  return impedimentoParaNegociar(frete, habilitacao, rosto?.status ?? null)
}

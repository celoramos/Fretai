import { ErroApi } from '../../../api/cliente'
import type { EventoFrete, Frete, Pagamento, Proposta } from '../../../api/tipos'
import { contratante } from '../../../formato'

/** Erro de permissão ou ausência vira "não tem": quem não participa do frete não vê histórico nem cobrança. */
export const talvez = <T,>(p: Promise<T>) => p.catch((e) => (e instanceof ErroApi && [403, 404].includes(e.problema.status) ? null : Promise.reject(e)))

/** Quem contratou, como o motorista fala: "Juliana" (pessoa física) ou o nome da empresa. */
export const nomeCurto = (f: Frete) => (f.cliente ? f.cliente.nome.split(' ')[0] : contratante(f).nome)

/** O que a página carrega e o painel de ações recebe. */
export type Dados = { frete: Frete; eventos: EventoFrete[]; pagamento: Pagamento | null; minha: Proposta | null }

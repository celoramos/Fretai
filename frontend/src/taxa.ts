/*
 * A taxa do Fretaí: quem contrata paga por cima do valor combinado, no mesmo Pix, e o motorista recebe o combinado
 * inteiro. A conta é a da API (Frete.taxaSobre). Com 0%, nada aparece nas telas.
 */
import { paraDigitar, reais } from './formato.ts'
import type { Pagamento } from './api/tipos'

/** A taxa e o total do Pix, ao centavo como na API; null quando não há o que somar. */
export function comTaxa(valor: number | null | undefined, percentual: number | null | undefined) {
  if (!valor || !(valor > 0) || !percentual) return null
  const centavos = Math.round(valor * 100)
  // Só com inteiros até a divisão: 0,5% de R$ 1 é meio centavo exato, e tem de subir como na API.
  const taxa = Math.round((centavos * Math.round(percentual * 100)) / 10000)
  return { taxa: taxa / 100, total: (centavos + taxa) / 100 }
}

/** A linha que acompanha todo valor que quem contrata vai pagar; null sem taxa. */
export function fraseDaTaxa(valor: number | null | undefined, percentual: number | null | undefined) {
  const soma = comTaxa(valor, percentual)
  return soma && `Mais R$\u00a0${reais(soma.taxa)} de taxa do Fretaí (${paraDigitar(percentual ?? 0)}%). Total no\u00a0Pix: R$\u00a0${reais(soma.total)}.`
}

/** O que voltou do frete, sem a taxa que voltou junto: ela não era do motorista. */
export const devolvidoDoFrete = (p: Pick<Pagamento, 'valorTotal' | 'valorDevolucao'>) => Math.min(p.valorDevolucao, p.valorTotal)

/** Um percentual da configuração, com as regras da API (TaxaDoServico). Vazio é ainda não decidido, e zero é decidido. */
export function lerTaxa(texto: string | undefined, nome: string) {
  const limpo = texto?.trim()
  if (!limpo) return null
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(limpo) || Number(limpo) > 100) {
    throw new Error(`${nome} precisa ser um número de 0 a 100, com ponto e até 2 casas (ex.: 3 ou 2.5). Veio: ${limpo}`)
  }
  return Number(limpo)
}

// Nos testes, que rodam no Node, não existe import.meta.env.
const env = import.meta.env as ImportMetaEnv | undefined

/** As taxas com que o app foi montado: são as do .env do servidor. null = ainda não decidida. */
export const TAXAS = {
  empresa: lerTaxa(env?.VITE_TAXA_EMPRESA, 'VITE_TAXA_EMPRESA'),
  pessoaFisica: lerTaxa(env?.VITE_TAXA_PESSOA_FISICA, 'VITE_TAXA_PESSOA_FISICA'),
}

import type { Preco } from '../api/tipos'
import { reais, reaisCentavos } from '../formato'

/** Valor em destaque: "R$" menor e mais claro que o número (briefing, seção 4). Os centavos
 *  aparecem quando existem; centavos força os dois, onde a conta fecha com as linhas de baixo (extrato). */
export function Valor({ valor, tamanho = 'normal', centavos = false }: { valor: number; tamanho?: 'normal' | 'grande'; centavos?: boolean }) {
  return (
    <span className={`valor valor--${tamanho}`}>
      <span className="valor__moeda">R$</span>
      {centavos ? reaisCentavos(valor) : reais(valor)}
    </span>
  )
}

/** O selo só existe quando há dinheiro retido ou liberado. Verde nunca é decorativo. */
export function SeloGarantido() {
  return (
    <span className="selo">Pagamento garantido</span>
  )
}

export function ChipPiso({ preco, valor }: { preco: Preco | null; valor: number | null }) {
  if (!preco?.pisoMinimo) return null
  const abaixo = valor != null && preco.abaixoDoPiso
  return (
    <span className={abaixo ? 'chip-piso chip-piso--abaixo' : 'chip-piso'} title={preco.coeficientesDeExemplo ? 'Calculado com coeficientes de exemplo, não com a tabela vigente.' : undefined}>
      {abaixo ? 'Abaixo do piso ANTT ' : 'Piso ANTT '}
      <span className="chip-piso__valor">R$&nbsp;{reais(preco.pisoMinimo)}</span>
      {preco.coeficientesDeExemplo && <span className="chip-piso__exemplo">exemplo</span>}
    </span>
  )
}

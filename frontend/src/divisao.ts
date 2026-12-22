import { lerReais, reaisCentavos } from './formato.ts'

/** Quanto do saldo fica com cada parte, ou o que impede a conta. */
export type Divisao = { motorista: number; contratante: number } | { erro: string }

/**
 * O administrador digita a parte do motorista, e o resto volta para quem contratou. A conta é feita em
 * centavos inteiros, para as duas partes somarem exatamente o saldo.
 */
export function dividirSaldo(texto: string, saldo: number): Divisao {
  if (!texto.trim()) return { erro: 'Informe quanto do saldo vai para o motorista. Pode ser zero.' }
  const valor = lerReais(texto)
  if (Number.isNaN(valor)) return { erro: 'Digite o valor em reais, como 1.500,00.' }
  if (valor < 0) return { erro: 'O valor não pode ser negativo.' }
  const centavos = Math.round(valor * 100)
  if (Math.abs(valor * 100 - centavos) > 1e-6) return { erro: 'Use no máximo duas casas nos centavos.' }
  const total = Math.round(saldo * 100)
  if (centavos > total) return { erro: `O saldo parado é de R$\u00a0${reaisCentavos(saldo)}: não dá para mandar mais que isso.` }
  return { motorista: centavos / 100, contratante: (total - centavos) / 100 }
}

import type { CobrancaEstadia, Frete } from './api/tipos'
import { contaDaParada, duracao } from './estadia.ts'
import { diaMes, reaisCentavos } from './formato.ts'

/*
 * O pagamento do tempo parado. O valor fecha na entrega, ou quando quem contratou cancela com o motorista já parado na
 * coleta. O Pix do frete já foi pago ou devolvido, então é outro Pix: quem contratou gera e paga, e o valor inteiro vai
 * para o motorista. A conta em si está em estadia.ts.
 */

const brl = (v: number) => `R$\u00a0${reaisCentavos(v)}`

/** Quanto quem contratou deve pelo tempo parado. Zero com a conta aberta e quando não passou das horas livres. */
export const estadiaDevida = ({ estadia }: Pick<Frete, 'estadia'>) => estadia?.aPagar ?? 0

/** O que quem contratou lê antes de cancelar, se o motorista já espera na coleta há mais do que as horas livres. */
export function estadiaSeCancelar({ status, estadia }: Pick<Frete, 'status' | 'estadia'>, agoraMs: number) {
  if (status !== 'ACEITO' || !estadia?.coleta) return null
  const { minutos, valor } = contaDaParada(estadia.coleta, estadia, agoraMs)
  if (!valor) return null
  return `O motorista já está na coleta há ${duracao(minutos)}. Cancelar não desfaz a estadia: até agora são ${brl(valor)}, pagos por outro Pix.`
}

/** Ninguém garante quando a estadia vai ser paga: enquanto não for, a frase diz só quem paga e para onde vai. */
export function fraseDoMotorista(devida: number, cobranca: CobrancaEstadia | null, quem: string) {
  if (cobranca?.status === 'LIBERADO') {
    return `A estadia de ${brl(cobranca.valor)} foi para a sua chave Pix${cobranca.repassadoEm ? ` em ${diaMes(cobranca.repassadoEm)}` : ''}.`
  }
  if (cobranca?.status === 'RETIDO') return `${quem} pagou a estadia de ${brl(cobranca.valor)}. O Pix está a caminho da sua conta.`
  return `Estadia de ${brl(devida)} a receber. ${quem} paga por um Pix separado, e o valor inteiro vai para a sua chave.`
}

/** A linha do Extrato enquanto a estadia não caiu. Só é dinheiro garantido depois que o Pix foi pago. */
export function estadiaAReceber(devida: number, cobranca: CobrancaEstadia | null) {
  if (devida <= 0 || cobranca?.status === 'LIBERADO') return null
  const garantido = cobranca?.status === 'RETIDO'
  return { valor: cobranca?.valor ?? devida, garantido, condicao: garantido ? 'a caminho da sua conta' : 'quando o Pix da estadia for pago' }
}

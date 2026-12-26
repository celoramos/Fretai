/*
 * Quem pode fechar com quem, dito antes do botão. A API confere tudo de novo no aceite e na proposta; aqui é
 * para ninguém tocar em "Aceitar" e só então descobrir que não podia.
 */
import type { Frete, Habilitacao, PerfilMotorista, Proposta, StatusIdentidade } from './api/tipos'
import { lerReais, reais } from './formato.ts'

/** Frete de empresa só fecha com o checklist da ANTT completo. Sem o perfil, quem responde é a API. */
export const podeFecharCom = (frete: Pick<Frete, 'empresa'>, perfil: Pick<PerfilMotorista, 'habilitadoAntt'> | undefined) =>
  frete.empresa == null || perfil == null || perfil.habilitadoAntt

export interface Impedimento {
  titulo: string
  texto: string
  /** O rótulo do botão que resolve; null quando só resta esperar. */
  acao: string | null
  para: string
}

const ROSTO: Record<Exclude<StatusIdentidade, 'APROVADA'>, Pick<Impedimento, 'titulo' | 'texto' | 'acao'>> = {
  NENHUMA: { titulo: 'Falta conferir seu rosto', texto: 'Para aceitar ou propor, mande a foto da CNH e uma selfie. Leva menos de um minuto.', acao: 'Conferir meu rosto' },
  RECUSADA: { titulo: 'Seu rosto não foi aceito', texto: 'A conferência foi recusada. Veja o motivo no Perfil e mande de novo.', acao: 'Conferir de novo' },
  EM_REVISAO: { titulo: 'Seu rosto está em revisão', texto: 'Avisamos no WhatsApp quando sair a resposta. Aí você já pode aceitar ou propor.', acao: null },
}

/**
 * O que falta para este motorista negociar este frete; null quando nada falta (ou não deu para consultar).
 * O rosto vem primeiro porque trava todos os fretes; a lista da ANTT, só os de empresa.
 */
export function impedimentoParaNegociar(frete: Pick<Frete, 'empresa'>, habilitacao: Habilitacao | null, rosto: StatusIdentidade | null): Impedimento | null {
  if (!habilitacao) return null
  const faltam = habilitacao.requisitos.filter((r) => !r.atendido)
  const outros = frete.empresa ? faltam.filter((r) => r.codigo !== 'ROSTO').map((r) => r.rotulo) : []
  if (faltam.some((r) => r.codigo === 'ROSTO')) {
    const base = ROSTO[rosto == null || rosto === 'APROVADA' ? 'NENHUMA' : rosto]
    return { ...base, texto: outros.length ? `${base.texto} Frete de empresa também pede: ${outros.join('; ')}.` : base.texto, para: '/motorista/perfil#rosto' }
  }
  if (outros.length === 0) return null
  return {
    titulo: 'Falta completar sua habilitação', texto: `Frete de empresa só fecha com tudo em dia. Falta: ${outros.join('; ')}.`,
    acao: 'Completar no Perfil', para: '/motorista/perfil#habilitacao',
  }
}

/** O que o campo da proposta mostra ao abrir: a oferta como a pessoa escreve ("4.850,50"), que lerProposta lê de volta igual. */
export const propostaInicial = (valor: number | null) => (valor != null ? reais(valor) : '')

/** O valor digitado na proposta, com milhar e vírgula como a pessoa escreve. */
export function lerProposta(texto: string) {
  const numero = lerReais(texto)
  return { numero, valido: Number.isFinite(numero) && numero > 0 }
}

/** A última proposta deste motorista no frete: a que ainda espera resposta ou a que foi recusada. */
export function respostaDaProposta(minhas: Proposta[] | undefined, freteId: string): { minha: Proposta | null; recusada: Proposta | null } {
  const ultima = (minhas ?? []).filter((p) => p.freteId === freteId).sort((a, b) => b.criadaEm.localeCompare(a.criadaEm))[0]
  return { minha: ultima?.status === 'ENVIADA' ? ultima : null, recusada: ultima?.status === 'RECUSADA' ? ultima : null }
}

/** O valor em duas partes, no centavo: a saída arredonda e a entrega fica com o resto, como na API. */
export function partesDoValor(valor: number, percentual: number) {
  const naSaida = Math.round(valor * percentual) / 100
  return { naSaida, naEntrega: Math.round((valor - naSaida) * 100) / 100 }
}

/** O adiantamento com que a proposta abre: o do anúncio. A combinar, o anúncio não diz; de pessoa física, não existe. */
export function adiantamentoInicial(frete: Pick<Frete, 'cliente' | 'valorACombinar' | 'adiantamentoAnunciado'>) {
  if (frete.cliente) return 0
  return frete.valorACombinar ? 40 : frete.adiantamentoAnunciado
}

/** O que o motorista recebe em cada ponta se aceitar o anúncio como está. */
export function aoAceitar(valor: number, percentual: number) {
  if (percentual <= 0) return 'O valor inteiro vai para você depois da entrega confirmada.'
  if (percentual >= 100) return 'O valor inteiro vai para você na saída.'
  const { naSaida, naEntrega } = partesDoValor(valor, percentual)
  return `R$\u00a0${reais(naSaida)} vão para você na saída e R$\u00a0${reais(naEntrega)} depois da entrega confirmada.`
}

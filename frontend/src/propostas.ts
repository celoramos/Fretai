/*
 * As propostas de um frete, prontas para comparar: em que ordem aparecem, quanto cada uma difere do que a
 * empresa ofereceu e o que falta em cada motorista. A tela só desenha.
 */
import type { Frete, PerfilMotorista, Proposta } from './api/tipos'
import { contar, reais } from './formato.ts'
import { podeFecharCom } from './negociacao.ts'

export interface PropostaComparada {
  proposta: Proposta
  perfil: PerfilMotorista | undefined
  podeFechar: boolean
  /** "R$ 250 a menos", ao lado do valor; null quando o frete é a combinar e não há oferta. */
  diferenca: string | null
  destaques: string[]
}

function diferencaDaOferta(frete: Pick<Frete, 'valor' | 'valorTotal' | 'valorACombinar'>, valor: number) {
  const oferta = frete.valorTotal ?? frete.valor
  if (frete.valorACombinar || oferta == null) return null
  if (valor === oferta) return 'igual à sua oferta'
  return `R$ ${reais(Math.abs(valor - oferta))} a ${valor < oferta ? 'menos' : 'mais'}`
}

/** O único que tem o melhor número; null com menos de dois candidatos ou com empate, que não elege ninguém. */
function unico(candidatas: { id: string; nota: number }[]) {
  if (candidatas.length < 2) return null
  const melhor = Math.max(...candidatas.map((c) => c.nota))
  const donos = candidatas.filter((c) => c.nota === melhor)
  return donos.length === 1 ? donos[0].id : null
}

/** Quem pode fechar primeiro, do menor valor para o maior: a primeira coluna é a que a empresa pode aceitar agora. */
export function compararPropostas(frete: Pick<Frete, 'empresa' | 'valor' | 'valorTotal' | 'valorACombinar'>, propostas: Proposta[],
  perfis: Record<string, PerfilMotorista | undefined>): PropostaComparada[] {
  const lista = propostas
    .map((proposta) => {
      const perfil = perfis[proposta.motorista.id]
      return { proposta, perfil, podeFechar: podeFecharCom(frete, perfil) }
    })
    .sort((a, b) => Number(b.podeFechar) - Number(a.podeFechar) || a.proposta.valor - b.proposta.valor)

  const aptas = lista.filter((c) => c.podeFechar)
  const menorValor = unico(aptas.map((c) => ({ id: c.proposta.id, nota: -c.proposta.valor })))
  const melhorNota = unico(aptas.flatMap((c) => (c.perfil?.mediaNotas != null ? [{ id: c.proposta.id, nota: c.perfil.mediaNotas }] : [])))
  return lista.map((c) => ({
    ...c,
    diferenca: diferencaDaOferta(frete, c.proposta.valor),
    destaques: [c.proposta.id === menorValor && 'Menor valor', c.proposta.id === melhorNota && 'Melhor nota'].filter((d) => d !== false),
  }))
}

const DOCUMENTOS = [{ tipo: 'CNH', nome: 'a CNH' }, { tipo: 'CRLV', nome: 'o CRLV' }]

export function documentosDe(perfil: Pick<PerfilMotorista, 'documentosVerificados'>) {
  const faltam = DOCUMENTOS.filter((d) => !perfil.documentosVerificados.includes(d.tipo)).map((d) => d.nome)
  return faltam.length === 0 ? { texto: 'CNH e CRLV conferidos', falta: false } : { texto: `Falta conferir ${faltam.join(' e ')}`, falta: true }
}

/** Nota, fretes e documentos conferidos, como no canvas: "Nota 4,9 · 132 fretes · CNH e CRLV conferidos". */
export function reputacaoDe(p: PerfilMotorista, comDocumentos: boolean) {
  const nota = p.mediaNotas != null ? `Nota ${p.mediaNotas.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}` : 'Sem nota ainda'
  const partes = [nota, contar(p.fretesConcluidos, 'frete', 'fretes')]
  if (comDocumentos) partes.push(documentosDe(p).texto)
  return partes.join(' · ')
}

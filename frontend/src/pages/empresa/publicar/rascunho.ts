import type { Frete, PublicarFrete as Pedido } from '../../../api/tipos'
import { lerReais, paraDigitar } from '../../../formato'
import { enderecoDe, PONTA_VAZIA, pontaDe, type Ponta } from '../../../ponta'

/** O formulário inteiro num objeto só: é o que se compara com o começo para saber se há algo a perder. */
export interface Rascunho {
  coleta: Ponta
  entrega: Ponta
  dataColeta: string
  descricao: string
  especie: string
  tipoCarga: string
  peso: string
  veiculos: string[]
  carrocerias: string[]
  rastreador: boolean
  complemento: boolean
  rosto: boolean
  aCombinar: boolean
  valor: string
  /** Quanto sai na partida para quem aceita direto, em %. */
  adiantamento: number
}

export const RASCUNHO_VAZIO: Rascunho = {
  coleta: PONTA_VAZIA, entrega: PONTA_VAZIA, dataColeta: '', descricao: '', especie: '', tipoCarga: 'CARGA_GERAL', peso: '',
  veiculos: [], carrocerias: [], rastreador: false, complemento: false, rosto: false, aCombinar: false, valor: '', adiantamento: 0,
}

/** O frete publicado de volta no formulário, no formato em que a empresa digitaria. */
export function rascunhoDe(f: Frete): Rascunho {
  return {
    coleta: pontaDe(f.coleta), entrega: pontaDe(f.entrega), dataColeta: f.dataColeta, descricao: f.descricaoCarga ?? '',
    especie: f.especieCarga ?? '', tipoCarga: f.tipoCargaAntt ?? 'CARGA_GERAL', peso: f.pesoKg != null ? paraDigitar(f.pesoKg) : '',
    veiculos: f.veiculosAceitos, carrocerias: f.carroceriasAceitas, rastreador: f.exigeRastreador, complemento: f.complemento,
    rosto: f.exigirRostoNaSaida,
    aCombinar: f.valorACombinar, valor: f.valor != null ? paraDigitar(f.valor) : '', adiantamento: f.adiantamentoAnunciado,
  }
}

// A ordem em que os caminhões foram marcados não muda o frete: a comparação ordena as listas.
export const assinatura = (r: Rascunho) => JSON.stringify({ ...r, veiculos: [...r.veiculos].sort(), carrocerias: [...r.carrocerias].sort() })

/** Campos que mostram o próprio erro. Os nomes são os da validação da API (PublicarFreteRequest). */
export const CAMPOS_DESENHADOS = new Set(['coleta', 'coleta.cep', 'entrega', 'entrega.cep', 'dataColeta', 'descricaoCarga', 'especieCarga',
  'pesoKg', 'tipoCargaAntt', 'valor', 'valorCoerente'])

export function pedidoDe(r: Rascunho): Pedido {
  const valor = r.aCombinar ? null : lerReais(r.valor)
  const peso = lerReais(r.peso)
  return {
    coleta: enderecoDe(r.coleta),
    entrega: enderecoDe(r.entrega),
    descricaoCarga: r.descricao.trim(),
    especieCarga: r.especie.trim(),
    tipoCargaAntt: r.tipoCarga,
    pesoKg: Number.isFinite(peso) ? peso : 0,
    valor: valor != null && Number.isFinite(valor) ? valor : null,
    valorACombinar: r.aCombinar,
    adiantamentoPercentual: r.aCombinar ? 0 : r.adiantamento,
    dataColeta: r.dataColeta,
    veiculosAceitos: r.veiculos,
    carroceriasAceitas: r.carrocerias,
    exigeRastreador: r.rastreador,
    complemento: r.complemento,
    exigirRostoNaSaida: r.rosto,
  }
}

/** Troca um campo do rascunho. */
export type Muda = <K extends keyof Rascunho>(campo: K) => (valor: Rascunho[K]) => void

/** A primeira mensagem de erro da API entre os campos dados. */
export type Erro = (...campos: string[]) => string | undefined

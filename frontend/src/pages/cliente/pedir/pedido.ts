import { useEffect, useState } from 'react'
import { api } from '../../../api/cliente'
import type { CategoriaVeiculo, Frete, SolicitarFrete, TipoCarga } from '../../../api/tipos'
import { FAIXAS_PESO, hoje, lerReais, TIPOS_CARGA } from '../../../formato'
import { enderecoDe, type Ponta, PONTA_VAZIA, pontaDe } from '../../../ponta'

/* O pedido de frete do cliente: o rascunho, o que o passo 1 confere e o que vai para a API. */

/** faixa: o kg de cima da faixa escolhida, ou "mais" (acima de 1,5 t), que pede o peso em kg. */
export interface Rascunho {
  coleta: Ponta
  entrega: Ponta
  dataColeta: string
  tipo: TipoCarga | null
  descricao: string
  faixa: string
  pesoKg: string
  categoria: CategoriaVeiculo
  nomeDestinatario: string
  telefoneDestinatario: string
  valor: string
  rosto: boolean
}

export const VAZIO: Rascunho = {
  coleta: PONTA_VAZIA, entrega: PONTA_VAZIA, dataColeta: '', tipo: null, descricao: '', faixa: '', pesoKg: '',
  categoria: 'VAN', nomeDestinatario: '', telefoneDestinatario: '', valor: '', rosto: false,
}

export const MAX_FOTOS = 5
export const MAIS = 'mais'

/** Os campos do passo 1 no celular, com os nomes da validação da API (SolicitarFreteRequest). */
export const DO_PASSO_1 = ['coleta', 'coleta.cep', 'entrega', 'entrega.cep', 'dataColeta', 'tipoCarga', 'descricaoCarga', 'pesoKg']
/** Campos que mostram o próprio erro; o resto sobe para o aviso do fim, para não sumir. */
export const kg = (n: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n)
export const DESENHADOS = new Set([...DO_PASSO_1, 'categoriaVeiculo', 'nomeDestinatario', 'telefoneDestinatario', 'valor', 'fotos'])

export const soDigitos = (s: string) => s.replace(/\D/g, '')
export const CHAVE_RASCUNHO = 'fretai.rascunho-frete'

/** O rascunho guardado nesta aba, completado com os campos que não existiam quando foi salvo. */
function lerRascunho(chave: string): Rascunho | null {
  try {
    const bruto = sessionStorage.getItem(chave)
    return bruto ? { ...VAZIO, ...(JSON.parse(bruto) as Partial<Rascunho>) } : null
  } catch {
    return null
  }
}

export const pesoDe = (r: Rascunho) => (r.faixa === MAIS ? lerReais(r.pesoKg) : Number(r.faixa))

/** O que o passo 1 precisa antes do Continuar. A API confere tudo de novo ao pedir. */
export function errosDoPasso1(r: Rascunho): Record<string, string> {
  const e: Record<string, string> = {}
  if (soDigitos(r.coleta.cep).length !== 8) e['coleta.cep'] = 'Digite os 8 números do CEP da coleta.'
  if (soDigitos(r.entrega.cep).length !== 8) e['entrega.cep'] = 'Digite os 8 números do CEP da entrega.'
  if (!r.dataColeta) e.dataColeta = 'Escolha o dia da coleta.'
  else if (r.dataColeta < hoje()) e.dataColeta = 'O dia da coleta não pode ter passado.'
  if (!r.tipo) e.tipoCarga = 'Diga o que vai levar.'
  if (!r.descricao.trim()) e.descricaoCarga = 'Conte o que vai no veículo.'
  if (!r.faixa) e.pesoKg = 'Escolha o peso aproximado.'
  else if (r.faixa === MAIS && !(pesoDe(r) > 0)) e.pesoKg = 'Digite o peso em kg.'
  return e
}

/** O rascunho do pedido, guardado na aba; com ?de=, preenchido com o frete anterior. */
export function useRascunho(chaveRascunho: string, params: URLSearchParams) {
  // O celular descarrega a aba quando a pessoa vai ao banco ou à câmera, e recarregar apagava os campos.
  // O rascunho fica na sessionStorage da aba (some ao fechá-la) e sai quando a pessoa deixa a tela.
  // As fotos não entram: arquivo não cabe ali, e escolher de novo é rápido.
  const [r, setR] = useState<Rascunho>(() => {
    const tipo = params.get('tipo') as TipoCarga | null
    const base = params.get('de') ? VAZIO : lerRascunho(chaveRascunho) ?? VAZIO
    return tipo && tipo in TIPOS_CARGA ? { ...base, tipo } : base
  })
  useEffect(() => {
    try {
      if (JSON.stringify(r) === JSON.stringify(VAZIO)) sessionStorage.removeItem(chaveRascunho)
      else sessionStorage.setItem(chaveRascunho, JSON.stringify(r))
    } catch {
      // Armazenamento bloqueado (aba anônima, cota cheia): o formulário segue, só não sobrevive ao recarregar.
    }
  }, [r, chaveRascunho])
  useEffect(() => () => {
    try {
      sessionStorage.removeItem(chaveRascunho)
    } catch {
      // idem
    }
  }, [chaveRascunho])

  // "Pedir de novo": a rota, o que vai, o tamanho e o peso do frete anterior. A data e o valor são novos.
  const de = params.get('de')
  useEffect(() => {
    if (!de) return
    let vivo = true
    api<Frete>('GET', `/api/fretes/${de}`).then((f) => {
      if (!vivo) return
      const peso = f.pesoKg
      const faixa = peso == null ? '' : FAIXAS_PESO.find((x) => x.kg != null && peso <= x.kg)?.kg?.toString() ?? MAIS
      setR((x) => ({
        ...x, coleta: pontaDe(f.coleta), entrega: pontaDe(f.entrega), descricao: f.descricaoCarga ?? '', tipo: f.tipoCarga ?? x.tipo,
        categoria: f.categoriaVeiculo ?? x.categoria, faixa, pesoKg: faixa === MAIS ? String(f.pesoKg) : '',
        nomeDestinatario: f.nomeDestinatario ?? '', telefoneDestinatario: f.telefoneDestinatario ?? '',
      }))
    }).catch(() => undefined) // sem o frete anterior a pessoa preenche do zero
    return () => {
      vivo = false
    }
  }, [de])
  return [r, setR] as const
}

/** O corpo do POST /api/fretes, com os nomes de SolicitarFreteRequest. */
export function montarPedido(r: Rascunho, clienteId: string): SolicitarFrete {
  const valor = lerReais(r.valor)
  return {
    clienteId,
    coleta: enderecoDe(r.coleta),
    entrega: enderecoDe(r.entrega),
    nomeDestinatario: r.nomeDestinatario.trim(),
    telefoneDestinatario: r.telefoneDestinatario.trim(),
    descricaoCarga: r.descricao.trim(),
    pesoKg: pesoDe(r),
    valor: Number.isFinite(valor) ? valor : 0,
    dataColeta: r.dataColeta,
    categoriaVeiculo: r.categoria,
    tipoCarga: r.tipo ?? 'OUTRO',
    exigirRostoNaSaida: r.rosto,
  }
}

export async function enviarFotos(freteId: string, fotos: { arquivo: File }[]) {
  // As fotos vão uma por uma depois que o frete existe. A que falhar não perde o pedido: o frete avisa e pede de novo.
  let falharam = 0
  for (const { arquivo } of fotos) {
    const dados = new FormData()
    dados.append('foto', arquivo)
    try {
      await api('POST', `/api/fretes/${freteId}/fotos`, dados)
    } catch {
      falharam++
    }
  }
  return falharam
}

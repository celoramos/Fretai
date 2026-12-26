/** Ocorrência na estrada na demonstração: abrir pelo frete, a fila do suporte e a solução. */
import type { Ocorrencia, Papel, TipoOcorrencia } from '../../tipos'
import { soAdmin } from '../contas'
import { telefones } from '../entrega'
import { invalido, json, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { ev, eventos, fretes } from '../semente'

const ROTULOS: Record<TipoOcorrencia, string> = {
  QUEBRA: 'Quebra do veículo', ACIDENTE: 'Acidente', ROUBO: 'Roubo ou furto',
  DIVERGENCIA_NA_ENTREGA: 'Divergência na entrega', OUTRO: 'Outro problema',
}
const PAPEL_DO_TOKEN: Record<string, Papel> = { 'demo-motorista': 'MOTORISTA', 'demo-empresa': 'EMPRESA', 'demo-cliente': 'CLIENTE' }
const ocorrencias: Ocorrencia[] = []

const doFrete = (freteId: string) => ocorrencias.filter((o) => o.freteId === freteId).sort((a, z) => z.abertaEm.localeCompare(a.abertaEm))

function abrir({ b, token }: Autenticado, freteId: string): Response {
  const f = fretes.find((x) => x.id === freteId)
  const papel = PAPEL_DO_TOKEN[token]
  if (!f) return problema(404, 'Não encontrado', 'Frete não encontrado.')
  if (!papel) return problema(403, 'Você não tem acesso a isso', 'Só o motorista e quem contratou abrem ocorrência neste frete.')
  const tipo = b.tipo as TipoOcorrencia
  const descricao = String(b.descricao ?? '').trim()
  const erros = errosDoPedido(tipo, descricao)
  if (erros) return invalido(erros)
  if (!['ACEITO', 'EM_TRANSITO', 'ENTREGUE'].includes(f.status)) return problema(422, 'Não deu para continuar', 'Ocorrência vale com o frete fechado, do aceite até o saldo sair.')
  if (doFrete(f.id).some((o) => !o.resolvidaEm)) return problema(422, 'Não deu para continuar', 'Já há uma ocorrência aberta neste frete; o suporte já está cuidando.')
  const nova: Ocorrencia = {
    id: crypto.randomUUID(), freteId: f.id, tipo, rotulo: ROTULOS[tipo], descricao, abertaPor: papel, abertaEm: new Date().toISOString(),
    latitude: typeof b.latitude === 'number' ? b.latitude : null, longitude: typeof b.longitude === 'number' ? b.longitude : null,
    resolvidaEm: null, resolucao: null, contato: null,
  }
  ocorrencias.push(nova)
  ;(eventos[f.id] ??= []).push({ ...ev(f.status, f.status, papel, 0), observacao: `Ocorrência aberta: ${nova.rotulo}.` })
  return json(nova, 201)
}

function errosDoPedido(tipo: TipoOcorrencia | undefined, descricao: string): Record<string, string> | null {
  const erros: Record<string, string> = {}
  if (!tipo || !ROTULOS[tipo]) erros.tipo = 'obrigatório'
  if (!descricao) erros.descricao = 'obrigatório'
  return Object.keys(erros).length ? erros : null
}

function paraSuporte(o: Ocorrencia): Ocorrencia {
  const f = fretes.find((x) => x.id === o.freteId)
  if (!f) return o
  return {
    ...o,
    contato: {
      coleta: `${f.coleta.cidade}/${f.coleta.uf}`, entrega: `${f.entrega.cidade}/${f.entrega.uf}`,
      motorista: f.motorista?.nome ?? null, telefoneMotorista: f.motorista ? telefones[f.motorista.id] ?? null : null,
      contratante: f.empresa ? f.empresa.nomeFantasia ?? f.empresa.razaoSocial : 'Cliente', telefoneContratante: '11933334444',
    },
  }
}

export const rotasDeOcorrencia: Rota<Autenticado>[] = [
  { metodo: 'POST', caminho: /^\/api\/fretes\/([^/]+)\/ocorrencias$/, responder: (c, m) => abrir(c, m[1]) },
  { metodo: 'GET', caminho: /^\/api\/fretes\/([^/]+)\/ocorrencias$/, responder: (_c, m) => json(doFrete(m[1])) },
  { metodo: 'GET', caminho: '/api/ocorrencias', responder: ({ token }) => soAdmin(token) ?? json(ocorrencias.filter((o) => !o.resolvidaEm).map(paraSuporte)) },
  {
    metodo: 'POST', caminho: /^\/api\/ocorrencias\/([^/]+)\/resolucao$/,
    responder: ({ b, token }, m) => {
      const negado = soAdmin(token)
      if (negado) return negado
      const o = ocorrencias.find((x) => x.id === m[1])
      const resolucao = String(b.resolucao ?? '').trim()
      if (!o) return problema(404, 'Não encontrado', 'Ocorrência não encontrada.')
      if (!resolucao) return invalido({ resolucao: 'obrigatório' })
      if (o.resolvidaEm) return problema(422, 'Não deu para continuar', 'Esta ocorrência já foi resolvida.')
      Object.assign(o, { resolvidaEm: new Date().toISOString(), resolucao })
      const f = fretes.find((x) => x.id === o.freteId)
      if (f) (eventos[f.id] ??= []).push({ ...ev(f.status, f.status, 'ADMIN', 0), observacao: `Ocorrência resolvida pelo suporte: ${resolucao}` })
      return json(paraSuporte(o))
    },
  },
]

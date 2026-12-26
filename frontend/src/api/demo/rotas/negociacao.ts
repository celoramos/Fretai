/** Propostas (aceite, recusa, retirada) e o acesso aos documentos do motorista. */
import type { Frete, Proposta } from '../../tipos'
import { acessos, documentos, podeVer } from '../cadastros'
import { json, pagina, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { M1, U_ADMIN, U_CLIENTE, U_EMPRESA, fretes, iso, propostas, registrar } from '../semente'

/** Fechado ou cancelado, o frete encerra as propostas que estavam em aberto. */
export function encerrarPropostas(freteId: string) {
  for (const p of propostas) if (p.freteId === freteId && p.status === 'ENVIADA') { p.status = 'RECUSADA'; p.respondidaEm = iso(0) }
}

/** Aceita a proposta: as outras do frete são recusadas, e o frete fecha com o motorista e o veículo dela. */
function aceitar(pr: Proposta, f: Frete) {
  pr.status = 'ACEITA'
  encerrarPropostas(f.id)
  registrar(f.id, f.status, 'ACEITO', f.cliente ? 'CLIENTE' : 'EMPRESA')
  Object.assign(f, {
    status: 'ACEITO', aceitoEm: iso(0), valorAcordado: pr.valor, adiantamentoPercentual: pr.adiantamentoPercentual,
    prazoEntrega: pr.prazoEntrega, veiculo: pr.veiculo,
    motorista: { id: pr.motorista.id, nome: pr.motorista.nome, tipoVeiculo: pr.veiculo?.categoria ?? null, placa: pr.veiculo?.placa ?? null },
  })
}

type DocumentoDemo = (typeof documentos)[number]

function acessosDoDocumento(doc: DocumentoDemo, { token }: Autenticado) {
  if (token !== 'demo-admin' && !(token === 'demo-motorista' && doc.motoristaId === M1)) return problema(403, 'Você não tem acesso a isso', 'Só o dono do documento vê quem o acessou.')
  return json(acessos[doc.id] ?? [])
}

function linkDoDocumento(doc: DocumentoDemo, { token }: Autenticado) {
  if (!podeVer(doc, token)) return problema(403, 'Você não tem acesso a isso', 'A empresa só vê os documentos do motorista depois de aceitar a proposta dele.')
  const papel = token === 'demo-motorista' ? 'MOTORISTA' : token === 'demo-admin' ? 'ADMIN' : token === 'demo-cliente' ? 'CLIENTE' : 'EMPRESA'
  ;(acessos[doc.id] ??= []).push({ usuarioId: { MOTORISTA: M1, ADMIN: U_ADMIN, CLIENTE: U_CLIENTE, EMPRESA: U_EMPRESA }[papel], papel, origem: '127.0.0.1', acessadoEm: iso(0) })
  return json({ url: doc.url, expiraEm: iso(10 / 1440) })
}

export const rotasDeNegociacao: Rota<Autenticado>[] = [
  {
    metodo: 'POST', caminho: /^\/api\/propostas\/([^/]+)\/(aceite|recusa)$/,
    responder: (_c, m) => {
      const pr = propostas.find((x) => x.id === m[1])
      if (!pr) return problema(404, 'Proposta não encontrada', 'Essa proposta não existe.')
      if (pr.status !== 'ENVIADA') return problema(409, 'Proposta já respondida', 'Essa proposta já foi respondida.')
      pr.respondidaEm = iso(0)
      if (m[2] === 'recusa') { pr.status = 'RECUSADA'; return json(pr) }
      const f = fretes.find((x) => x.id === pr.freteId)
      if (!f) return problema(404, 'Frete não encontrado', 'Esse frete não existe ou foi removido.')
      aceitar(pr, f)
      return json(pr)
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/propostas\/([^/]+)\/retirada$/,
    responder: (_c, m) => {
      const pr = propostas.find((x) => x.id === m[1])
      if (!pr) return problema(404, 'Proposta não encontrada', 'Essa proposta não existe.')
      if (pr.status !== 'ENVIADA') return problema(409, 'Proposta já respondida', 'Essa proposta já foi respondida.')
      Object.assign(pr, { status: 'RETIRADA', respondidaEm: iso(0) })
      // Como na API: sem nenhuma proposta em aberto, o frete volta para a vitrine.
      const f = fretes.find((x) => x.id === pr.freteId)
      if (f?.status === 'PROPOSTA_ENVIADA' && !propostas.some((x) => x.freteId === f.id && x.status === 'ENVIADA')) {
        registrar(f.id, f.status, 'PUBLICADO', 'MOTORISTA')
        f.status = 'PUBLICADO'
      }
      return json(pr)
    },
  },
  {
    metodo: 'GET', caminho: '/api/propostas/minhas',
    responder: (_c) => json(pagina(propostas.filter((x) => x.motorista.id === M1))),
  },
  {
    caminho: /^\/api\/documentos\/([^/]+)\/(link|acessos)$/,
    responder: (c, m) => {
      const doc = documentos.find((x) => x.id === m[1])
      if (!doc) return problema(404, 'Documento não encontrado', 'Esse documento não existe.')
      if (c.metodo === 'GET' && m[2] === 'acessos') return acessosDoDocumento(doc, c)
      if (c.metodo === 'POST' && m[2] === 'link') return linkDoDocumento(doc, c)
      return null
    },
  },
]

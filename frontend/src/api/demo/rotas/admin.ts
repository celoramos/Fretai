/** O que só o administrador faz: documentos, contestações e o piso ANTT. */
import type { Frete, Pagamento } from '../../tipos'
import { dataDaqui, documentos, empresasPendentes, semUrl } from '../cadastros'
import { rotuloDocumento, temValidade } from '../../../documento'
import { reaisCentavos } from '../../../formato'
import { soAdmin } from '../contas'
import { canhotos } from '../entrega'
import { coeficientes } from '../regras'
import { invalido, json, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { ev, eventos, fretes, iso, pagamentos, perfisMotorista, registrar } from '../semente'

/** A regra da API (Pagamento.dividirSaldo): o que não vai para o motorista volta para quem contratou. */
function dividirSaldo(pg: Pagamento, f: Frete, parte: number) {
  if (!(parte >= 0 && parte <= pg.valorSaldo)) return problema(422, 'Não deu para continuar', `O saldo guardado é de R$ ${reaisCentavos(pg.valorSaldo)}: não dá para mandar mais que isso ao motorista.`)
  const devolucao = Math.round((pg.valorSaldo - parte) * 100) / 100
  const comATaxa = devolucao === pg.valorTotal && pg.taxa > 0
  Object.assign(pg, { valorSaldo: parte, valorDevolucao: comATaxa ? pg.valorCobrado : devolucao, devolvidoEm: devolucao > 0 ? iso(0) : null })
  ;(eventos[f.id] ??= []).push({ ...ev(f.status, f.status, 'ADMIN', 0),
    observacao: `Contestação procedente. Do saldo, R$ ${reaisCentavos(parte)} para o motorista e R$ ${reaisCentavos(devolucao)} de volta para quem contratou.${comATaxa ? ` A taxa do Fretaí, de R$ ${reaisCentavos(pg.taxa)}, também volta.` : ''}` })
  return null
}

/** A regra da API (Documento.verificar): quem vence pede a validade, e vencido não se verifica. */
function validadeRecusada(tipo: string, validoAte: string | null) {
  if (temValidade(tipo) && !validoAte) return problema(422, 'Não deu para continuar', `Informe a validade impressa no documento (${rotuloDocumento(tipo)}).`)
  if (validoAte && validoAte < dataDaqui(0)) return problema(422, 'Não deu para continuar', 'Documento vencido. Recuse-o para o motorista enviar um em dia.')
  return null
}

export const rotasDoAdmin: Rota<Autenticado>[] = [
  { metodo: 'GET', caminho: '/api/empresas/pendentes', responder: ({ token }) => soAdmin(token) ?? json(empresasPendentes) },
  {
    metodo: 'POST', caminho: /^\/api\/empresas\/([^/]+)\/(aprovacao|recusa)$/,
    responder: ({ b, token }, m) => {
      const negado = soAdmin(token)
      if (negado) return negado
      const i = empresasPendentes.findIndex((e) => e.id === m[1])
      if (i < 0) return problema(409, 'Não dá para fazer isso agora', 'Este cadastro já foi analisado.')
      if (m[2] === 'recusa' && !String(b.motivo ?? '').trim()) return invalido({ motivo: 'Diga à empresa por que o cadastro foi recusado.' })
      empresasPendentes.splice(i, 1)
      return json({ id: m[1], situacao: m[2] === 'recusa' ? 'RECUSADA' : 'APROVADA' })
    },
  },
  { metodo: 'GET', caminho: '/api/admin/liquidez', responder: ({ token }) => soAdmin(token) ?? json(liquidezDemo()) },
  {
    metodo: 'GET', caminho: '/api/documentos/pendentes',
    responder: ({ token }) => {
      return soAdmin(token) ?? json(documentos.filter((d) => !d.verificado && !d.recusadoEm).sort((a, z) => a.criadoEm.localeCompare(z.criadoEm)).map(semUrl))
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/documentos\/([^/]+)\/verificacao$/,
    responder: ({ b, token }, m) => {
      const negado = soAdmin(token)
      if (negado) return negado
      const doc = documentos.find((x) => x.id === m[1])
      if (!doc) return problema(404, 'Documento não encontrado', 'Esse documento não existe.')
      if (doc.recusadoEm) return problema(422, 'Não deu para continuar', 'Este documento foi recusado. O motorista precisa enviar outro.')
      const validoAte = typeof b?.validoAte === 'string' && b.validoAte ? b.validoAte : null
      const recusa = validadeRecusada(doc.tipo, validoAte)
      if (recusa) return recusa
      Object.assign(doc, { verificado: true, verificadoEm: iso(0), validoAte })
      const perfil = perfisMotorista[doc.motoristaId]
      if (perfil && doc.tipo !== 'COMPROVANTE' && !perfil.documentosVerificados.includes(doc.tipo)) perfil.documentosVerificados.push(doc.tipo)
      return json(semUrl(doc))
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/documentos\/([^/]+)\/recusa$/,
    responder: ({ b, token }, m) => {
      const negado = soAdmin(token)
      if (negado) return negado
      const doc = documentos.find((x) => x.id === m[1])
      if (!doc) return problema(404, 'Documento não encontrado', 'Esse documento não existe.')
      if (doc.verificado) return problema(422, 'Não deu para continuar', 'Este documento já foi verificado.')
      if (doc.recusadoEm) return problema(422, 'Não deu para continuar', 'Este documento já foi recusado.')
      const motivo = String(b.motivo ?? '').trim()
      if (!motivo) return invalido({ motivo: 'Diga ao motorista por que o documento foi recusado.' })
      if (motivo.length > 300) return invalido({ motivo: 'O motivo deve ter até 300 caracteres.' })
      Object.assign(doc, { recusadoEm: iso(0), motivoRecusa: motivo })
      return json(semUrl(doc))
    },
  },
  {
    metodo: 'GET', caminho: '/api/canhotos/contestacoes',
    responder: ({ token }) => {
      return soAdmin(token) ?? json(Object.values(canhotos).filter((c) => c.contestado && !c.resolucao))
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/fretes\/([^/]+)\/canhoto\/resolucao$/,
    responder: ({ b, token }, m) => {
      const negado = soAdmin(token)
      if (negado) return negado
      const c = canhotos[m[1]]
      if (!c) return problema(404, 'Não encontramos isso', 'Este frete ainda não tem canhoto.')
      if (b.resolucao !== 'ENTREGA_CONFIRMADA' && b.resolucao !== 'CONTESTACAO_PROCEDENTE') return invalido({ resolucao: 'Informe a resolução.' })
      const pg = pagamentos.find((x) => x.freteId === c.freteId)
      const f = fretes.find((x) => x.id === c.freteId)
      const recusa = b.resolucao === 'CONTESTACAO_PROCEDENTE' && pg && f ? dividirSaldo(pg, f, Number(b.valorMotorista ?? Number.NaN)) : null
      if (recusa) return recusa
      c.resolucao = b.resolucao
      // Decidida, o saldo destrava; a janela de contestação já passou, então ele sai na hora. Na API, em até 5 minutos.
      if (pg && f) {
        Object.assign(pg, { saldoBloqueado: false, status: 'LIBERADO', saldoLiberadoEm: iso(0) })
        registrar(f.id, f.status, 'PAGO', null)
        Object.assign(f, { status: 'PAGO', pagoEm: iso(0) })
      }
      return json(c)
    },
  },
  {
    metodo: 'GET', caminho: '/api/piso-antt',
    responder: (_c) => json(coeficientes),
  },
  {
    metodo: 'PUT', caminho: /^\/api\/piso-antt\/([A-Z_]+)\/(\d+)$/,
    responder: ({ b, token }, m) => {
      const negado = soAdmin(token)
      if (negado) return negado
      const c = coeficientes.find((x) => x.tipoCarga === m[1] && x.numeroEixos === Number(m[2]))
      if (!c) return problema(404, 'Não encontramos isso', 'Coeficiente não encontrado.')
      const erros: Record<string, string> = {}
      if (!(Number(b.ccd) >= 0)) erros.ccd = 'deve ser maior ou igual a 0'
      if (!(Number(b.cc) >= 0)) erros.cc = 'deve ser maior ou igual a 0'
      if (!String(b.fonte ?? '').trim()) erros.fonte = 'Informe a fonte dos coeficientes.'
      if (Object.keys(erros).length) return invalido(erros)
      const fonte = String(b.fonte).trim()
      Object.assign(c, { ccd: Number(b.ccd), cc: Number(b.cc), fonte, exemplo: fonte === 'EXEMPLO', atualizadoEm: iso(0) })
      return json(c)
    },
  },
]

/** Liquidez da demonstração: a mesma conta do backend, sobre os fretes de exemplo, sem os travados. */
function liquidezDemo() {
  const aceitos = fretes.filter((f) => f.aceitoEm)
  const minutos = aceitos.map((f) => Math.round((Date.parse(f.aceitoEm ?? '') - Date.parse(f.criadoEm)) / 60_000)).sort((a, z) => a - z)
  const percentil = (p: number) => (minutos.length ? minutos[Math.max(0, Math.ceil((p / 100) * minutos.length) - 1)] : null)
  const pracas = new Map<string, { cidade: string; uf: string; publicados: number; aceitos: number }>()
  for (const f of fretes) {
    const p = pracas.get(`${f.coleta.cidade}/${f.coleta.uf}`) ?? { cidade: f.coleta.cidade, uf: f.coleta.uf, publicados: 0, aceitos: 0 }
    p.publicados++
    if (f.aceitoEm) p.aceitos++
    pracas.set(`${f.coleta.cidade}/${f.coleta.uf}`, p)
  }
  return {
    de: iso(-30), ate: iso(0), publicados: fretes.length, aceitos: aceitos.length,
    canceladosSemAceite: fretes.filter((f) => f.status === 'CANCELADO' && !f.aceitoEm).length,
    taxaAceite: fretes.length ? aceitos.length / fretes.length : null,
    minutosAteAceiteMediana: percentil(50), minutosAteAceiteP90: percentil(90),
    porPraca: [...pracas.values()].sort((a, z) => z.publicados - a.publicados).map((p) => ({ ...p, taxaAceite: p.aceitos / p.publicados })),
    travados: [],
  }
}

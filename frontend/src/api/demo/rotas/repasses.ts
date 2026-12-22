/** Os Pix parados na demonstração: um com a chave já trocada, outro com a que falhou e uma devolução a quem contratou. */
import type { RepasseParado } from '../../tipos'
import { soAdmin } from '../contas'
import { telefones } from '../entrega'
import { json, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { ev, eventos, fretes, iso, pagamentos } from '../semente'

const parados: { id: string; freteId: string; motivo: string; ultimaTentativaEm: string; chaveTrocada: boolean }[] = [
  { id: 'r-f23', freteId: 'f23', motivo: 'Chave Pix não encontrada', ultimaTentativaEm: iso(-0.4), chaveTrocada: true },
  { id: 'r-f24', freteId: 'f24', motivo: 'Conta de destino encerrada', ultimaTentativaEm: iso(-0.1), chaveTrocada: false },
  { id: 'r-f20', freteId: 'f20', motivo: 'Estorno recusado pelo banco de destino', ultimaTentativaEm: iso(-0.05), chaveTrocada: false },
]

function paraTela({ freteId, ...p }: (typeof parados)[number]): RepasseParado[] {
  const f = fretes.find((x) => x.id === freteId)
  const pg = pagamentos.find((x) => x.freteId === freteId)
  if (!f?.motorista || !pg) return []
  const comum = { ...p, freteId, coleta: `${f.coleta.cidade}/${f.coleta.uf}`, entrega: `${f.entrega.cidade}/${f.entrega.uf}`, tentativas: 3 }
  if (pg.valorDevolucao > 0) {
    return [{ ...comum, destinatario: f.empresa?.razaoSocial ?? f.cliente?.nome ?? '', telefone: '1133445566', parcela: 'DEVOLUCAO', valor: pg.valorDevolucao }]
  }
  return [{
    ...comum, destinatario: f.motorista.nome, telefone: telefones[f.motorista.id] ?? null, parcela: 'ADIANTAMENTO', valor: pg.valorAdiantamento,
  }]
}

export const rotasDeRepasse: Rota<Autenticado>[] = [
  { metodo: 'GET', caminho: '/api/admin/repasses/parados', responder: ({ token }) => soAdmin(token) ?? json(parados.flatMap(paraTela)) },
  {
    metodo: 'POST', caminho: /^\/api\/admin\/repasses\/([^/]+)\/reenvio$/,
    responder: ({ token }, m) => {
      const negado = soAdmin(token)
      if (negado) return negado
      const parado = parados.find((x) => x.id === m[1])
      const f = fretes.find((x) => x.id === parado?.freteId)
      const pg = pagamentos.find((x) => x.freteId === parado?.freteId)
      if (!parado || !f || !pg) return problema(409, 'Operação não permitida no status atual', 'Este Pix não está mais parado. Atualize a fila.')
      parados.splice(parados.indexOf(parado), 1)
      if (pg.valorDevolucao > 0) {
        ;(eventos[f.id] ??= []).push({ ...ev(f.status, f.status, 'ADMIN', 0), observacao: 'Devolução para quem contratou reenviada pelo suporte.' })
        pg.devolvidoEm = iso(0)
        return json({ status: 'ENVIADO', motivo: null })
      }
      ;(eventos[f.id] ??= []).push({ ...ev(f.status, f.status, 'ADMIN', 0),
        observacao: `Pix do adiantamento reenviado pelo suporte${parado.chaveTrocada ? ', para a chave Pix nova do motorista.' : '.'}` })
      // Para a mesma chave que já falhou, a demonstração mostra a recusa.
      if (!parado.chaveTrocada) return json({ status: 'FALHOU', motivo: parado.motivo })
      Object.assign(pg, { status: 'ADIANTAMENTO_LIBERADO', adiantamentoLiberadoEm: iso(0) })
      return json({ status: 'ENVIADO', motivo: null })
    },
  },
]

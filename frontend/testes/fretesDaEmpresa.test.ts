import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Frete, StatusFrete } from '../src/api/tipos.ts'
import { emGrupos, pendenciaDe, pendencias, valorDe } from '../src/fretesDaEmpresa.ts'

const frete = (id: string, status: StatusFrete) => ({ id, status, coleta: { cidade: 'Campinas', uf: 'SP' }, entrega: { cidade: 'Santos', uf: 'SP' } }) as Frete
const TODOS: StatusFrete[] = ['PUBLICADO', 'PROPOSTA_ENVIADA', 'ACEITO', 'EM_TRANSITO', 'ENTREGUE', 'PAGO', 'CANCELADO']

describe('o que está parado esperando a empresa', () => {
  it('leva direto à aba que resolve', () => {
    assert.deepEqual(pendenciaDe(frete('a', 'ACEITO'), new Set(['a'])), { tipo: 'pix', acao: 'Pagar o Pix', para: '/empresa/fretes/a?aba=pagamento' })
    assert.deepEqual(pendenciaDe(frete('b', 'PROPOSTA_ENVIADA'), new Set()), { tipo: 'propostas', acao: 'Responder propostas', para: '/empresa/fretes/b' })
    assert.deepEqual(pendenciaDe(frete('c', 'ENTREGUE'), new Set()), { tipo: 'entrega', acao: 'Conferir a entrega', para: '/empresa/fretes/c?aba=entrega' })
  })

  it('com o Pix pago, na estrada, concluído ou cancelado, nada', () => {
    for (const s of ['PUBLICADO', 'ACEITO', 'EM_TRANSITO', 'PAGO', 'CANCELADO'] as const) assert.equal(pendenciaDe(frete('a', s), new Set()), null, s)
  })

  it('do mais urgente para o menos: Pix, propostas, entrega; e, no mesmo tipo, na ordem da lista', () => {
    const lista = [frete('e', 'ENTREGUE'), frete('p1', 'PROPOSTA_ENVIADA'), frete('x', 'ACEITO'), frete('p2', 'PROPOSTA_ENVIADA'), frete('n', 'PAGO')]
    assert.deepEqual(pendencias(lista, new Set(['x'])).map((p) => p.frete.id), ['x', 'p1', 'p2', 'e'])
  })
})

describe('o valor na lista', () => {
  it('é o fechado, com os centavos do adicional de feriado', () => {
    assert.equal(valorDe({ ...frete('a', 'ACEITO'), valor: 2250, valorTotal: 2553.75, valorAcordado: 2553.75 }), 'R$ 2.553,75')
    assert.equal(valorDe({ ...frete('b', 'PUBLICADO'), valor: 2250, valorTotal: 2250 }), 'R$ 2.250')
  })
})

describe('os fretes em grupos, na lista ao lado do detalhe', () => {
  it('todo status tem um grupo, e nenhum frete some ou se repete', () => {
    const grupos = emGrupos(TODOS.map((s) => frete(s, s)))
    assert.deepEqual(grupos.flatMap((g) => g.fretes.map((f) => f.id)), TODOS)
    assert.deepEqual(grupos.map((g) => g.rotulo), ['Recebendo propostas', 'Na estrada', 'Entregues e pagos', 'Cancelados'])
  })

  it('grupo vazio não aparece', () => {
    assert.deepEqual(emGrupos([frete('a', 'PAGO')]).map((g) => g.rotulo), ['Entregues e pagos'])
    assert.deepEqual(emGrupos([]), [])
  })
})

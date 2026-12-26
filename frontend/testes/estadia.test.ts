import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Estadia, ParadaEstadia } from '../src/api/tipos.ts'
import { contaDaParada, duracao } from '../src/estadia.ts'

const CHEGADA = '2026-12-14T10:00:00Z'
const H = 3_600_000

function estadia(capacidadeKg: number | null): Estadia {
  return { coleta: null, entrega: null, capacidadeKg, baseCapacidade: capacidadeKg == null ? null : 'VEICULO', valorToneladaHora: 2.5, franquiaHoras: 5, total: null, aPagar: null }
}
const parado: ParadaEstadia = { chegada: CHEGADA, saida: null, minutos: 0, horasCobradas: 0, valor: null }

describe('contaDaParada', () => {
  it('dentro das 5 h livres não cobra e diz quando começa', () => {
    const c = contaDaParada(parado, estadia(30000), Date.parse(CHEGADA) + 4 * H)
    assert.equal(c.horas, 0)
    assert.equal(c.valor, 0)
    assert.equal(c.comecaEm, '2026-12-14T15:00:00.000Z')
  })

  it('hora começada conta inteira: 8h20 numa carreta de 30 t dá 4 h e R$ 300', () => {
    const c = contaDaParada(parado, estadia(30000), Date.parse(CHEGADA) + 8 * H + 20 * 60_000)
    assert.equal(c.minutos, 500)
    assert.equal(c.horas, 4)
    assert.equal(c.valor, 300)
  })

  it('com saída, vale o que o servidor contou, não o relógio', () => {
    const saiu: ParadaEstadia = { ...parado, saida: '2026-12-14T16:30:00Z', minutos: 390 }
    const c = contaDaParada(saiu, estadia(700), Date.parse(CHEGADA) + 48 * H)
    assert.equal(c.horas, 2)
    assert.equal(c.valor, 3.5)
  })

  it('sem capacidade, mostra o tempo e não inventa valor', () => {
    assert.equal(contaDaParada(parado, estadia(null), Date.parse(CHEGADA) + 7 * H).valor, null)
  })
})

describe('duracao', () => {
  it('escreve minutos e horas', () => {
    assert.equal(duracao(45), '45 min')
    assert.equal(duracao(125), '2 h 05 min')
  })
})

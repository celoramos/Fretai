import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { serveParaContinuar, vencido } from '../src/rascunho.ts'

const AGORA = Date.parse('2026-12-23T15:00:00Z')
const horas = (h: number) => AGORA - h * 3_600_000
const rascunho = (r: object = {}) => ({ freteId: 'f2', usuarioId: 'm1', nome: 'Doca 3', foto: new Blob(['x']), assinatura: null, salvoEm: horas(1), ...r })

describe('rascunho da entrega', () => {
  it('volta para o mesmo motorista, com a foto ou com a assinatura', () => {
    assert.equal(serveParaContinuar(rascunho(), 'm1', AGORA), true)
    assert.equal(serveParaContinuar(rascunho({ foto: null, assinatura: new Blob(['y']) }), 'm1', AGORA), true)
  })
  it('não aparece para outra conta no mesmo aparelho', () => assert.equal(serveParaContinuar(rascunho(), 'm2', AGORA), false))
  it('sem foto nem assinatura não há o que continuar', () => {
    assert.equal(serveParaContinuar(rascunho({ foto: null }), 'm1', AGORA), false)
    assert.equal(serveParaContinuar(undefined, 'm1', AGORA), false)
  })
  it('vence em 3 dias: a assinatura de quem recebeu não fica esquecida no aparelho', () => {
    assert.equal(vencido(rascunho({ salvoEm: horas(71) }), AGORA), false)
    assert.equal(vencido(rascunho({ salvoEm: horas(73) }), AGORA), true)
    assert.equal(serveParaContinuar(rascunho({ salvoEm: horas(73) }), 'm1', AGORA), false)
  })
})

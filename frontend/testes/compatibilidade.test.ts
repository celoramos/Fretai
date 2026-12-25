import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Frete, Veiculo } from '../src/api/tipos'
import { motivoDeNenhumLevar, veiculoQueLeva } from '../src/compatibilidade.ts'

const frete = (f: Partial<Frete> = {}) => ({
  cliente: null, categoriaVeiculo: null, pesoKg: 27000, veiculosAceitos: ['CARRETA'], carroceriasAceitas: ['SIDER'], exigeRastreador: false, ...f,
}) as Frete
const veiculo = (id: string, v: Partial<Veiculo> = {}) => ({ id, categoria: 'CAMINHAO', tipo: 'CARRETA', carroceria: 'SIDER', rastreador: true, ...v }) as Veiculo

describe('o veículo dele que leva o frete', () => {
  const toco = veiculo('toco', { tipo: 'TOCO' })
  const carreta = veiculo('carreta')
  it('é o primeiro que serve, não o primeiro da lista', () => assert.equal(veiculoQueLeva(frete(), [toco, carreta])?.id, 'carreta'))
  it('não existe quando nenhum serve', () => {
    assert.equal(veiculoQueLeva(frete(), [toco]), null)
    assert.equal(motivoDeNenhumLevar(frete(), [toco]), 'tipo não aceito')
  })
  it('em frete de empresa a van também tem limite de peso', () => {
    const aberto = frete({ pesoKg: 14000, veiculosAceitos: [], carroceriasAceitas: [] })
    const van = veiculo('van', { categoria: 'VAN', tipo: null, carroceria: null, rastreador: false })
    assert.equal(veiculoQueLeva(aberto, [van, carreta])?.id, 'carreta')
    assert.equal(motivoDeNenhumLevar(aberto, [van]), 'sua van leva até 1.500 kg')
    assert.equal(veiculoQueLeva({ ...aberto, pesoKg: 1200 }, [van, carreta])?.id, 'van')
  })
  it('entre os que servem, prefere o que tem capacidade para a carga', () => {
    const aberto = frete({ pesoKg: 14000, veiculosAceitos: [], carroceriasAceitas: [] })
    const tresQuartos = veiculo('3/4', { tipo: 'TOCO', capacidadeKg: 4000 })
    assert.equal(veiculoQueLeva(aberto, [tresQuartos, veiculo('carreta', { capacidadeKg: 30000 })])?.id, 'carreta')
    assert.equal(veiculoQueLeva(aberto, [tresQuartos, veiculo('sem número')])?.id, 'sem número')
    assert.equal(veiculoQueLeva(aberto, [tresQuartos])?.id, '3/4', 'a capacidade digitada orienta, não impede')
  })
  it('sem saber quais ele tem, não há veículo nem impedimento', () => {
    assert.equal(veiculoQueLeva(frete(), null), null)
    assert.equal(motivoDeNenhumLevar(frete(), null), null)
  })
})

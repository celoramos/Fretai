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
  it('sem saber quais ele tem, não há veículo nem impedimento', () => {
    assert.equal(veiculoQueLeva(frete(), null), null)
    assert.equal(motivoDeNenhumLevar(frete(), null), null)
  })
})

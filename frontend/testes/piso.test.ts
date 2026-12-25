import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Coeficiente, Frete, Veiculo } from '../src/api/tipos'
import { comPisoDoVeiculo } from '../src/piso.ts'

const frete = (f: Partial<Frete> = {}) => ({
  tipoCargaAntt: 'CARGA_GERAL', distanciaKm: 516.8, valor: 3000, valorTotal: 3000,
  preco: { pisoMinimo: 2557.18, eixosConsiderados: 2, coeficientesDeExemplo: false, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: null }, ...f,
}) as Frete
const carreta = { categoria: 'CAMINHAO', tipo: 'CARRETA', numeroEixos: 5 } as Veiculo
const linha = (numeroEixos: number, ccd: number, cc: number) => ({ tipoCarga: 'CARGA_GERAL', numeroEixos, ccd, cc, exemplo: false }) as Coeficiente
const tabela = [linha(2, 4.0738, 451.84), linha(5, 6.8284, 657.56), linha(6, 7.5347, 671.93)]

describe('o piso com o caminhão de quem vai', () => {
  it('troca o piso do menor caminhão aceito pelo do caminhão dele', () => {
    const { preco } = comPisoDoVeiculo(frete(), carreta, tabela)
    assert.equal(preco?.pisoMinimo, 4186.48)
    assert.equal(preco?.eixosConsiderados, 5)
    assert.equal(preco?.abaixoDoPiso, true, 'R$ 3.000 passa no de 2 eixos e fica abaixo no de 5')
  })
  it('valor que paga o piso dele não vira alerta', () => assert.equal(comPisoDoVeiculo(frete({ valorTotal: 4900 }), carreta, tabela).preco?.abaixoDoPiso, false))
  it('caminhão sem eixos no cadastro vale os do tipo, como na API', () => {
    assert.equal(comPisoDoVeiculo(frete(), { ...carreta, numeroEixos: null }, tabela).preco?.eixosConsiderados, 5)
  })
  it('fica como veio sem caminhão, sem tabela, sem piso ou com os mesmos eixos', () => {
    const f = frete()
    assert.equal(comPisoDoVeiculo(f, null, tabela), f)
    assert.equal(comPisoDoVeiculo(f, carreta, null), f)
    assert.equal(comPisoDoVeiculo(f, { ...carreta, numeroEixos: 2 }, tabela), f)
    assert.equal(comPisoDoVeiculo(f, { ...carreta, numeroEixos: 9 }, tabela), f)
    const semPiso = frete({ preco: null })
    assert.equal(comPisoDoVeiculo(semPiso, carreta, tabela), semPiso)
  })
})

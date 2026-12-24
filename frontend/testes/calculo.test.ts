import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { calcularViagem, pedidoDoPiso, type Viagem } from '../src/calculo.ts'

/** O caso do canvas: R$ 380 por 22 km, 9 km/l, diesel a R$ 6,19, contando a volta vazio. */
const canvas: Viagem = { valor: 380, distanciaKm: 22, consumoKmL: 9, dieselLitro: 6.19, pedagio: 0, outros: 0, voltaVazio: true }
const perto = (obtido: number | null, esperado: number) => assert.ok(obtido != null && Math.abs(obtido - esperado) < 0.005, `${obtido} não é ${esperado}`)

describe('"Esse frete paga a viagem?"', () => {
  it('o caso do canvas: diesel de 44 km, sobra e reais por km rodado com carga', () => {
    const conta = calcularViagem(canvas)
    assert.ok(conta)
    perto(conta.diesel, 30.26)     // 44 km ÷ 9 km/l × 6,19
    perto(conta.custo, 30.26)
    perto(conta.sobra, 349.74)     // 380 − 30,26
    perto(conta.porKm, 17.27)      // 380 ÷ 22: a volta vazio não entra no divisor
  })

  it('sem contar a volta, o diesel é o de uma perna só', () => {
    perto(calcularViagem({ ...canvas, voltaVazio: false })?.diesel ?? null, 15.13)
  })

  it('pedágio e outros custos entram no custo; custo maior que o valor dá sobra negativa (a tela diz "Falta")', () => {
    const conta = calcularViagem({ ...canvas, pedagio: 18.4, outros: 400 })
    assert.ok(conta)
    perto(conta.pedagioEOutros, 418.4)
    perto(conta.custo, 448.66)
    perto(conta.sobra, -68.66)
  })

  it('sem distância, consumo ou preço do diesel não há conta', () => {
    assert.equal(calcularViagem({ ...canvas, distanciaKm: null }), null)
    assert.equal(calcularViagem({ ...canvas, consumoKmL: 0 }), null)
    assert.equal(calcularViagem({ ...canvas, dieselLitro: Number.NaN }), null)
  })

  it('sem o valor do frete, o custo sai e a sobra fica em branco', () => {
    const conta = calcularViagem({ ...canvas, valor: null })
    assert.ok(conta)
    perto(conta.custo, 30.26)
    assert.equal(conta.sobra, null)
    assert.equal(conta.porKm, null)
  })

  it('custo extra negativo ou ilegível conta como zero, em vez de baratear a viagem', () => {
    perto(calcularViagem({ ...canvas, pedagio: -50, outros: Number.NaN })?.custo ?? null, 30.26)
  })
})

describe('o pedido do piso da ANTT', () => {
  it('o piso da ANTT não depende do diesel: pede com consumo e diesel neutros, que a API exige acima de zero', () => {
    assert.deepEqual(pedidoDoPiso({ km: 430, valor: 4850, tipoCarga: 'CARGA_GERAL', eixos: '5' }), {
      distanciaKm: 430, consumoKmPorLitro: 1, precoDieselLitro: 1, pedagio: null, outrosCustos: null,
      tipoCargaAntt: 'CARGA_GERAL', numeroEixos: 5, valorOferecido: 4850,
    })
  })

  it('valor do frete vazio ou zero não vai no pedido do piso: a API recusa zero', () => {
    assert.equal(pedidoDoPiso({ km: 430, valor: 0, tipoCarga: 'CARGA_GERAL', eixos: '5' })?.valorOferecido, null)
    assert.equal(pedidoDoPiso({ km: 430, valor: null, tipoCarga: 'CARGA_GERAL', eixos: '5' })?.valorOferecido, null)
  })

  it('sem distância, carga ou eixos não há pedido de piso', () => {
    const inteiro = { km: 430, valor: null, tipoCarga: 'CARGA_GERAL', eixos: '5' }
    assert.equal(pedidoDoPiso({ ...inteiro, km: null }), null)
    assert.equal(pedidoDoPiso({ ...inteiro, km: 0 }), null)
    assert.equal(pedidoDoPiso({ ...inteiro, tipoCarga: '' }), null)
    assert.equal(pedidoDoPiso({ ...inteiro, eixos: '' }), null)
  })
})

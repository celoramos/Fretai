import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { dividirSaldo } from '../src/divisao.ts'

describe('dividir o saldo de uma contestação procedente', () => {
  it('o que não vai para o motorista volta para quem contratou', () => {
    assert.deepEqual(dividirSaldo('1.500,00', 2170), { motorista: 1500, contratante: 670 })
  })

  it('os extremos valem: nada para o motorista, ou tudo', () => {
    assert.deepEqual(dividirSaldo('0', 2170), { motorista: 0, contratante: 2170 })
    assert.deepEqual(dividirSaldo('R$ 2.170', 2170), { motorista: 2170, contratante: 0 })
  })

  it('a conta fecha nos centavos, sem sobra de ponto flutuante', () => {
    assert.deepEqual(dividirSaldo('0,10', 0.3), { motorista: 0.1, contratante: 0.2 })
    assert.deepEqual(dividirSaldo('1000,10', 2170), { motorista: 1000.1, contratante: 1169.9 })
  })

  it('vazio, ilegível, negativo, acima do saldo ou com fração de centavo: diz o que está errado', () => {
    assert.deepEqual(dividirSaldo('', 2170), { erro: 'Informe quanto do saldo vai para o motorista. Pode ser zero.' })
    assert.deepEqual(dividirSaldo('metade', 2170), { erro: 'Digite o valor em reais, como 1.500,00.' })
    assert.deepEqual(dividirSaldo('-10', 2170), { erro: 'O valor não pode ser negativo.' })
    assert.deepEqual(dividirSaldo('2170,01', 2170), { erro: 'O saldo parado é de R$\u00a02.170,00: não dá para mandar mais que isso.' })
    assert.deepEqual(dividirSaldo('10,005', 2170), { erro: 'Use no máximo duas casas nos centavos.' })
  })
})

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { consultaDaPrevia, diferencaDoPiso, eixosDoPiso, menorCaminhao } from '../src/previa.ts'

const ponta = (cep: string) => ({ cep, numero: '', complemento: '', pontoReferencia: '' })
const pedido = (coleta: string, entrega: string, veiculos: string[] = []) => consultaDaPrevia({ coleta: ponta(coleta), entrega: ponta(entrega), tipoCarga: 'CARGA_GERAL', veiculos })

describe('o que se pergunta à API enquanto o frete é preenchido', () => {
  it('nada, enquanto falta um número de um dos CEPs', () => {
    assert.equal(pedido('', ''), null)
    assert.equal(pedido('13069-380', '20931-00'), null)
    assert.equal(pedido('1306', '20931-000'), null)
  })

  it('com ou sem traço, é a mesma pergunta', () => {
    assert.equal(pedido('13069380', ' 20931000 ')?.consulta, 'coletaCep=13069-380&entregaCep=20931-000&tipoCargaAntt=CARGA_GERAL')
    assert.deepEqual(pedido('13069380', '20931000'), pedido('13069-380', '20931-000'))
  })

  it('a ordem em que os caminhões foram marcados não muda a pergunta', () => {
    assert.equal(pedido('13069-380', '20931-000', ['TRUCK', 'CARRETA'])?.consulta, pedido('13069-380', '20931-000', ['CARRETA', 'TRUCK'])?.consulta)
    assert.match(pedido('13069-380', '20931-000', ['TRUCK', 'CARRETA'])?.consulta ?? '', /veiculosAceitos=CARRETA&veiculosAceitos=TRUCK$/)
  })
})

describe('o valor digitado perto do piso', () => {
  const conta = (valor: number, piso: number, mais = {}) => diferencaDoPiso({ valor, piso, exemplo: false, feriado: false, ...mais })

  it('acima e igual, só a diferença', () => {
    assert.deepEqual(conta(4850, 3920), { texto: 'R$\u00a0930 acima do piso', abaixo: false })
    assert.deepEqual(conta(3920, 3920), { texto: 'Igual ao piso', abaixo: false })
  })

  it('abaixo, diz que a lei não deixa; com a tabela de exemplo, só a diferença', () => {
    assert.deepEqual(conta(3800, 3920), { texto: 'R$\u00a0120 abaixo do piso. A lei não permite contratar por menos.', abaixo: true })
    assert.deepEqual(conta(3800, 3920, { exemplo: true }), { texto: 'R$\u00a0120 abaixo do piso', abaixo: true })
  })

  it('os centavos do piso aparecem: arredondar faria a empresa digitar um valor que a API recusa', () => {
    assert.equal(conta(14374, 14374.43)?.texto, 'R$\u00a00,43 abaixo do piso. A lei não permite contratar por menos.')
    assert.equal(conta(14374.43, 14374.43)?.texto, 'Igual ao piso')
  })

  it('em feriado a API soma o adicional antes de comparar: abaixo ainda não é reprovado', () => {
    assert.deepEqual(conta(3800, 3920, { feriado: true }), { texto: 'R$\u00a0120 abaixo do piso, antes do adicional de feriado', abaixo: false })
  })

  it('sem valor, sem comparação', () => {
    assert.equal(conta(Number.NaN, 3920), null)
    assert.equal(conta(0, 3920), null)
  })
})

describe('os eixos da conta do piso', () => {
  it('o caminhão desenhado é o da conta: o de menos eixos entre os marcados, em qualquer ordem', () => {
    assert.equal(menorCaminhao(['CARRETA', 'TRUCK']), 'TRUCK')
    assert.equal(menorCaminhao(['TRUCK', 'BITRUCK', 'RODOTREM']), 'TRUCK')
    assert.equal(menorCaminhao(['CARRETA_LS', 'CARRETA']), 'CARRETA')
    assert.equal(menorCaminhao([]), null)
  })

  it('com um caminhão marcado, os dele; com vários ou nenhum, diz que é o menor', () => {
    assert.equal(eixosDoPiso(5, 1), '5 eixos')
    assert.equal(eixosDoPiso(5, 2), '5 eixos, o menor caminhão aceito')
    assert.equal(eixosDoPiso(2, 0), '2 eixos, o menor caminhão aceito')
  })
})

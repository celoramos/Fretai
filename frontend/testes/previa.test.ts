import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { comAdicional, consultaDaPrevia, diferencaDoPiso, eixosDoPiso, menorCaminhao } from '../src/previa.ts'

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
  const conta = (valor: number, piso: number, mais = {}) => diferencaDoPiso({ valor, piso, exemplo: false, ...mais })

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

  it('em feriado vale o total, como na API: 3.800 fica abaixo, mas 4.313 com o adicional passa', () => {
    assert.deepEqual(conta(comAdicional(3800, 13.5)?.total ?? 0, 3920), { texto: 'R$\u00a0393 acima do piso', abaixo: false })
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

describe('o adicional de feriado, antes de confirmar', () => {
  it('soma o percentual do dia e arredonda ao centavo como a API', () => {
    assert.deepEqual(comAdicional(300.9, 13.5), { adicional: 40.62, total: 341.52 })
    assert.deepEqual(comAdicional(1500, 13.5), { adicional: 202.5, total: 1702.5 })
    // Meio centavo sobe, como o HALF_UP da API: 1,00 x 13,5% = 0,135.
    assert.deepEqual(comAdicional(1, 13.5), { adicional: 0.14, total: 1.14 })
  })

  it('dia comum, valor vazio ou API sem o percentual: não há o que somar', () => {
    assert.equal(comAdicional(300, null), null)
    assert.equal(comAdicional(300, undefined), null)
    assert.equal(comAdicional(Number.NaN, 13.5), null)
    assert.equal(comAdicional(0, 13.5), null)
  })
})

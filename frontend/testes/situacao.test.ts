import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Pagamento, StatusPagamento } from '../src/api/tipos.ts'
import { pixGarantido, situacaoParaMotorista } from '../src/situacao.ts'

const pix = (status: StatusPagamento, saldoBloqueado = false) => ({ status, saldoBloqueado }) as Pagamento

describe('o Pix está guardado?', () => {
  it('só depois de pago; sem cobrança, pendente ou devolvido, não', () => {
    assert.equal(pixGarantido(null), false)
    assert.equal(pixGarantido(pix('PENDENTE')), false)
    assert.equal(pixGarantido(pix('ESTORNADO')), false)
    assert.equal(pixGarantido(pix('RETIDO')), true)
    assert.equal(pixGarantido(pix('ADIANTAMENTO_LIBERADO')), true)
    assert.equal(pixGarantido(pix('LIBERADO')), true)
  })
})

describe('a situação do frete, dita para o motorista', () => {
  it('fechado sem o Pix nunca manda para a coleta', () => {
    for (const p of [null, pix('PENDENTE')]) {
      assert.equal(situacaoParaMotorista('ACEITO', p), 'Fechado, esperando o Pix')
    }
  })

  it('com o Pix guardado, vá para a coleta', () => {
    assert.equal(situacaoParaMotorista('ACEITO', pix('RETIDO')), 'Pix guardado, vá para a coleta')
  })

  it('entrega contestada não diz que o saldo está em análise como se fosse rotina', () => {
    assert.equal(situacaoParaMotorista('ENTREGUE', pix('ADIANTAMENTO_LIBERADO', true)), 'Entrega contestada')
    assert.equal(situacaoParaMotorista('ENTREGUE', pix('ADIANTAMENTO_LIBERADO')), 'Entregue, saldo em análise')
  })

  it('entregue sem o Pix pago diz que falta o Pix', () => {
    assert.equal(situacaoParaMotorista('ENTREGUE', pix('PENDENTE')), 'Entregue, falta o Pix')
  })

  it('as outras situações não dependem do Pix', () => {
    assert.equal(situacaoParaMotorista('EM_TRANSITO', null), 'Em viagem')
    assert.equal(situacaoParaMotorista('PAGO', pix('LIBERADO')), 'Pago')
  })
})

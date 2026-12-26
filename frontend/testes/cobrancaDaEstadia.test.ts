import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { CobrancaEstadia, Estadia, StatusFrete } from '../src/api/tipos.ts'
import { estadiaAReceber, estadiaDevida, estadiaSeCancelar, fraseDoMotorista } from '../src/cobrancaDaEstadia.ts'
import { recebidoNoMes } from '../src/recebimentos.ts'

const estadia = (aPagar: number | null): Estadia => ({
  coleta: null, entrega: null, capacidadeKg: 30000, baseCapacidade: 'VEICULO', valorToneladaHora: 2.5, franquiaHoras: 5, total: 300, aPagar,
})
const naColeta = (horas: number, status: StatusFrete = 'ACEITO') => ({
  status, estadia: { ...estadia(null), coleta: { chegada: new Date(AGORA - horas * 3_600_000).toISOString(), saida: null, minutos: 0, horasCobradas: 0, valor: null } },
})
const AGORA = Date.parse('2026-12-24T20:00:00Z')
const dia = (ano: number, mes: number, d: number) => new Date(ano, mes - 1, d, 12).toISOString()

function cobranca(status: CobrancaEstadia['status'], valor = 300, repassadoEm: string | null = null): CobrancaEstadia {
  return { id: 'e1', freteId: 'f1', status, valor, cobrancaId: 'cob_e1', pixCopiaECola: null, pixQrCodeBase64: null, vencimento: dia(2026, 12, 26), pagoEm: null, repassadoEm }
}
const semNbsp = (t: string | undefined) => t?.replace(/\u00a0/g, ' ')

describe('estadiaDevida', () => {
  it('vale o que a API fechou, e não a conta que ainda corre', () => {
    assert.equal(estadiaDevida({ estadia: estadia(300) }), 300)
    assert.equal(estadiaDevida({ estadia: estadia(null) }), 0)
    assert.equal(estadiaDevida({ estadia: estadia(0) }), 0)
    assert.equal(estadiaDevida({ estadia: null }), 0)
  })
})

describe('estadiaSeCancelar', () => {
  it('com o motorista parado além das horas livres, diz quanto já deve antes de cancelar', () => {
    assert.equal(semNbsp(estadiaSeCancelar(naColeta(7.5), AGORA) ?? ''), 'O motorista já está na coleta há 7 h 30 min. Cancelar não desfaz a estadia: até agora são R$ 225,00, pagos por outro Pix.')
  })

  it('dentro das horas livres, sem chegada ou sem frete fechado, não há o que avisar', () => {
    assert.equal(estadiaSeCancelar(naColeta(4), AGORA), null)
    assert.equal(estadiaSeCancelar({ status: 'ACEITO', estadia: null }, AGORA), null)
    assert.equal(estadiaSeCancelar(naColeta(9, 'EM_TRANSITO'), AGORA), null)
  })
})

describe('o que o motorista lê da estadia', () => {
  it('enquanto ninguém pagou, com ou sem Pix gerado, diz quem paga e não promete data', () => {
    for (const c of [null, cobranca('PENDENTE')]) {
      assert.equal(semNbsp(fraseDoMotorista(300, c, 'Juliana')), 'Estadia de R$ 300,00 a receber. Juliana paga por um Pix separado, e o valor inteiro vai para a sua chave.')
    }
  })

  it('pago e a caminho; depois, na conta com o dia', () => {
    assert.equal(semNbsp(fraseDoMotorista(300, cobranca('RETIDO'), 'Juliana')), 'Juliana pagou a estadia de R$ 300,00. O Pix está a caminho da sua conta.')
    assert.match(fraseDoMotorista(300, cobranca('LIBERADO', 300, dia(2026, 12, 24)), 'Juliana'), /300,00 foi para a sua chave Pix em 24/)
  })
})

describe('a estadia no dinheiro do motorista', () => {
  it('só conta como garantida depois que o Pix caiu', () => {
    assert.deepEqual(estadiaAReceber(300, null), { valor: 300, garantido: false, condicao: 'quando o Pix da estadia for pago' })
    assert.deepEqual(estadiaAReceber(300, cobranca('PENDENTE')), { valor: 300, garantido: false, condicao: 'quando o Pix da estadia for pago' })
    assert.deepEqual(estadiaAReceber(300, cobranca('RETIDO')), { valor: 300, garantido: true, condicao: 'a caminho da sua conta' })
    assert.equal(estadiaAReceber(300, cobranca('LIBERADO', 300, dia(2026, 12, 24))), null)
    assert.equal(estadiaAReceber(0, null), null)
  })

  it('entra no recebido do mês em que caiu, sem contar o frete duas vezes', () => {
    const paga = cobranca('LIBERADO', 300, dia(2026, 12, 24))
    assert.deepEqual(recebidoNoMes([], new Date(2026, 11, 30), [paga, cobranca('RETIDO', 900)]), { total: 300, fretes: 1 })
    assert.deepEqual(recebidoNoMes([], new Date(2026, 10, 30), [paga]), { total: 0, fretes: 0 })
  })
})

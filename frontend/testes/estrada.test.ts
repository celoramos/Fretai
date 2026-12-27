import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { EventoFrete, Frete, Pagamento } from '../src/api/tipos.ts'
import { cenaDoFrete, dinheiroDaEstrada, etapaDe, marcosDaEstrada } from '../src/estrada.ts'

const AGORA = new Date('2026-12-23T12:00:00-03:00').getTime()
const pix = (p: Partial<Pagamento>) => ({
  status: 'RETIDO', valorTotal: 5100, taxa: 0, valorCobrado: 5100, valorAdiantamento: 2040, valorSaldo: 3060, valorDevolucao: 0, saldoBloqueado: false,
  adiantamentoLiberadoEm: null, saldoLiberavelApos: null, saldoLiberadoEm: null, devolvidoEm: null, estornadoEm: null, ...p,
}) as Pagamento
const frete = (f: Partial<Frete>) => ({ status: 'ACEITO', valorAcordado: 5100, dataColeta: '2026-12-22', prazoEntrega: null, ...f }) as Frete
const dinheiro = (f: Partial<Frete>, p: Pagamento | null, visao: 'motorista' | 'contratante' = 'motorista') => dinheiroDaEstrada(frete(f), p, visao, AGORA)

describe('em que etapa da estrada o frete está', () => {
  it('o aceite sem Pix e com Pix são etapas diferentes', () => {
    assert.equal(etapaDe('ACEITO', null), 'sem-pix')
    assert.equal(etapaDe('ACEITO', pix({ status: 'PENDENTE' })), 'sem-pix')
    assert.equal(etapaDe('ACEITO', pix({})), 'guardado')
  })

  it('a entrega contestada para a estrada', () => {
    assert.equal(etapaDe('ENTREGUE', pix({ saldoBloqueado: true })), 'contestado')
    assert.equal(etapaDe('ENTREGUE', pix({})), 'entregue')
  })

  it('o caminhão só tem três lugares: coleta, estrada e entrega; sem Pix, ele nem aparece', () => {
    assert.equal(cenaDoFrete('sem-pix').veiculo, 'ausente')
    assert.deepEqual(cenaDoFrete('guardado'), { posicao: 0, veiculo: 'carregando' })
    assert.deepEqual(cenaDoFrete('na-estrada'), { posicao: 0.5, veiculo: 'fechado' })
    assert.deepEqual(cenaDoFrete('entregue'), { posicao: 1, veiculo: 'descarregado' })
    assert.equal(cenaDoFrete('pago').posicao, 1)
    assert.equal(cenaDoFrete('cancelado').veiculo, 'ausente')
  })
})

describe('o dinheiro embaixo da estrada', () => {
  it('na vitrine não há dinheiro guardado para mostrar', () => {
    assert.deepEqual(dinheiro({ status: 'PUBLICADO' }, null), [])
  })

  it('sem a cobrança gerada, só o valor fechado, esperando o Pix', () => {
    const [unica, ...resto] = dinheiro({}, null)
    assert.equal(resto.length, 0)
    assert.deepEqual(unica, { nome: 'Valor fechado', valor: 5100, icone: 'espera', tom: 'neutro', texto: 'Esperando o Pix' })
  })

  it('Pix guardado: diz quando cada parte sai', () => {
    const [saida, entrega] = dinheiro({}, pix({}))
    assert.deepEqual([saida.nome, saida.valor, saida.icone, saida.tom, saida.texto], ['Na saída', 2040, 'cadeado', 'garantido', 'Guardado, sai quando carregar'])
    assert.deepEqual([entrega.nome, entrega.valor, entrega.texto], ['Na entrega', 3060, 'Guardado, sai na entrega'])
  })

  it('na estrada, o adiantamento que caiu tem dia e hora', () => {
    const p = pix({ status: 'ADIANTAMENTO_LIBERADO', adiantamentoLiberadoEm: '2026-12-21T23:48:00' })
    assert.equal(dinheiro({ status: 'EM_TRANSITO' }, p)[0].texto, 'Caiu em 21/12, às 23h48')
    assert.equal(dinheiro({ status: 'EM_TRANSITO' }, p, 'contratante')[0].texto, 'Pago em 21/12, às 23h48')
    assert.equal(dinheiro({ status: 'EM_TRANSITO' }, p)[0].icone, 'certo')
  })

  it('já saiu e o Pix ainda não caiu: está a caminho, e não "sai quando carregar"', () => {
    assert.equal(dinheiro({ status: 'EM_TRANSITO' }, pix({}))[0].texto, 'A caminho da sua conta')
    assert.equal(dinheiro({ status: 'EM_TRANSITO' }, pix({}), 'contratante')[0].texto, 'A caminho do motorista')
  })

  it('entregue: o saldo diz a partir de quando sai, e depois do prazo que está a caminho', () => {
    const p = (apos: string) => pix({ status: 'ADIANTAMENTO_LIBERADO', adiantamentoLiberadoEm: '2026-12-21T23:48:00', saldoLiberavelApos: apos })
    assert.equal(dinheiro({ status: 'ENTREGUE' }, p('2026-12-24T19:00:00'))[1].texto, 'Sai depois de 24/12, às 19h00')
    assert.equal(dinheiro({ status: 'ENTREGUE' }, p('2026-12-22T19:00:00'))[1].texto, 'A caminho da sua conta')
  })

  it('contestado: o saldo para, em laranja', () => {
    const saldo = dinheiro({ status: 'ENTREGUE' }, pix({ status: 'ADIANTAMENTO_LIBERADO', saldoBloqueado: true }))[1]
    assert.deepEqual([saldo.icone, saldo.tom, saldo.texto], ['parado', 'alerta', 'Parado até a decisão'])
  })

  it('sem adiantamento combinado, uma parte só', () => {
    const partes = dinheiro({}, pix({ valorAdiantamento: 0, valorSaldo: 5100 }))
    assert.deepEqual(partes.map((p) => [p.nome, p.valor]), [['Na entrega', 5100]])
  })

  it('Pix pendente não é dinheiro guardado: nada de verde', () => {
    for (const parte of dinheiro({}, pix({ status: 'PENDENTE' }))) assert.notEqual(parte.tom, 'garantido')
  })

  it('devolvido: volta para quem pagou, e não fica verde', () => {
    const partes = dinheiro({ status: 'CANCELADO' }, pix({ status: 'ESTORNADO', estornadoEm: '2026-12-22T10:05:00' }))
    assert.deepEqual(partes, [{ nome: 'Pix devolvido', valor: 5100, icone: 'certo', tom: 'neutro', texto: 'Voltou para quem pagou em 22/12, às 10h05' }])
    assert.match(dinheiro({ status: 'CANCELADO' }, pix({ status: 'ESTORNADO' }), 'contratante')[0].texto, /^Voltou para você/)
  })

  it('com a taxa do Fretaí, quem pagou vê voltar o Pix inteiro, e o motorista só o frete', () => {
    const cancelado = pix({ status: 'ESTORNADO', taxa: 153, valorCobrado: 5253 })
    assert.equal(dinheiro({ status: 'CANCELADO' }, cancelado, 'contratante')[0].valor, 5253)
    assert.equal(dinheiro({ status: 'CANCELADO' }, cancelado)[0].valor, 5100)
    const tudoDeVolta = pix({ status: 'LIBERADO', valorAdiantamento: 0, valorSaldo: 0, taxa: 153, valorCobrado: 5253, valorDevolucao: 5253 })
    assert.equal(dinheiro({ status: 'PAGO' }, tudoDeVolta, 'contratante')[0].valor, 5253)
    assert.equal(dinheiro({ status: 'PAGO' }, tudoDeVolta)[0].valor, 5100)
  })

  it('contestação decidida a favor de quem pagou: as partes continuam somando o total', () => {
    const p = pix({ status: 'LIBERADO', valorSaldo: 1000, valorDevolucao: 2060, adiantamentoLiberadoEm: '2026-12-21T23:48:00', saldoLiberadoEm: '2026-12-23T09:00:00', devolvidoEm: '2026-12-23T09:00:00' })
    const partes = dinheiro({ status: 'PAGO' }, p)
    assert.equal(partes.reduce((t, x) => t + x.valor, 0), 5100)
    assert.deepEqual([partes[2].nome, partes[2].tom], ['Devolvido', 'neutro'])
  })
})

describe('as datas nas pontas da estrada', () => {
  const evento = (para: EventoFrete['para'], ocorridoEm: string) => ({ para, ocorridoEm }) as EventoFrete

  it('antes da saída, o combinado', () => {
    assert.deepEqual(marcosDaEstrada(frete({ prazoEntrega: '2026-12-24' }), []), { coleta: 'Coleta ter, 22/12', entrega: 'Até qui, 24/12' })
    assert.equal(marcosDaEstrada(frete({}), []).entrega, null)
    assert.equal(marcosDaEstrada({ dataColeta: null, prazoEntrega: null }, []).coleta, null)
  })

  it('depois, o que aconteceu', () => {
    const e = [evento('EM_TRANSITO', '2026-12-21T23:48:00'), evento('ENTREGUE', '2026-12-22T18:05:00')]
    assert.deepEqual(marcosDaEstrada(frete({ status: 'ENTREGUE' }), e), { coleta: 'Saiu 21/12, 23h48', entrega: 'Chegou 22/12, 18h05' })
  })
})

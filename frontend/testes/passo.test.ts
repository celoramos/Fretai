import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Frete, Pagamento, StatusFrete } from '../src/api/tipos'
import { linkMapa, passoDoMotorista } from '../src/passo.ts'

const parada = { chegada: '2026-12-21T17:05:00Z', saida: null, minutos: 0, horasCobradas: 0, valor: 0 }
const frete = (status: StatusFrete, f: Partial<Frete> = {}) => ({
  id: 'f1', status, valor: 5100, valorAcordado: 5100, exigirRostoNaSaida: false, estadia: null,
  entrega: { cidade: 'Curitiba' }, cliente: null, empresa: { id: 'e1' }, ...f,
}) as Frete
const pix = (status: Pagamento['status'], p: Partial<Pagamento> = {}) => ({
  status, valorTotal: 5100, valorAdiantamento: 2040, valorSaldo: 3060, saldoBloqueado: false,
  adiantamentoLiberadoEm: null, saldoLiberavelApos: null, saldoLiberadoEm: null, valorDevolucao: 0, ...p,
}) as Pagamento
const AGORA = new Date(2026, 11, 22, 19, 0).getTime()
const passo = (f: Frete, p: Pagamento | null, pulou = false, agora = AGORA) => passoDoMotorista({ frete: f, pagamento: p, pulou, quem: 'Cerâmica Paulista' }, agora)

describe('uma ação por vez, na ordem da viagem', () => {
  it('sem o Pix, ninguém sai: a única ação é falar com quem paga', () => {
    for (const p of [null, pix('PENDENTE'), pix('ESTORNADO')]) {
      const { frase, acao } = passo(frete('ACEITO'), p)
      assert.equal(acao, 'conversar')
      assert.equal(frase, 'Não saia ainda. Cerâmica Paulista precisa pagar o Pix.')
    }
  })
  it('com o Pix guardado: chegar, e só depois iniciar a viagem', () => {
    assert.equal(passo(frete('ACEITO'), pix('RETIDO')).acao, 'chegar')
    const chegou = frete('ACEITO', { estadia: { coleta: parada, entrega: null } as Frete['estadia'] })
    assert.equal(passo(chegou, pix('RETIDO')).acao, 'sair')
  })
  it('na estrada: chegar, e só depois registrar a entrega', () => {
    const saiu = { coleta: { ...parada, saida: '2026-12-21T19:00:00Z' }, entrega: null } as Frete['estadia']
    assert.equal(passo(frete('EM_TRANSITO', { estadia: saiu }), pix('ADIANTAMENTO_LIBERADO')).acao, 'chegar')
    const chegou = { ...saiu, entrega: parada } as Frete['estadia']
    assert.equal(passo(frete('EM_TRANSITO', { estadia: chegou }), pix('ADIANTAMENTO_LIBERADO')).acao, 'registrar')
  })
  it('se o GPS não deixou marcar a chegada, dá para seguir: ninguém fica preso', () => {
    assert.equal(passo(frete('ACEITO'), pix('RETIDO'), true).acao, 'sair')
    assert.equal(passo(frete('EM_TRANSITO'), pix('RETIDO'), true).acao, 'registrar')
  })
  it('depois da entrega, o que resta é o frete de volta; contestado, nada', () => {
    assert.equal(passo(frete('ENTREGUE'), pix('ADIANTAMENTO_LIBERADO')).acao, 'volta')
    assert.equal(passo(frete('PAGO'), pix('LIBERADO')).acao, 'volta')
    assert.equal(passo(frete('ENTREGUE'), pix('ADIANTAMENTO_LIBERADO', { saldoBloqueado: true })).acao, null)
  })
})

describe('a frase diz onde está o dinheiro, só com o que a API confirmou', () => {
  it('adiantamento que caiu e adiantamento que ainda está a caminho não são a mesma frase', () => {
    const f = frete('EM_TRANSITO')
    assert.equal(passo(f, pix('ADIANTAMENTO_LIBERADO')).frase, 'Boa viagem. Os R$ 2.040 da saída já caíram na sua conta.')
    assert.equal(passo(f, pix('RETIDO')).frase, 'Boa viagem. Os R$ 2.040 da saída estão a caminho da sua conta.')
    assert.equal(passo(f, pix('RETIDO', { valorAdiantamento: 0, valorSaldo: 5100 })).frase, 'Boa viagem. O dinheiro está guardado e sai depois da entrega.')
    assert.equal(passo(f, null).frase, 'Boa viagem.')
  })
  it('entregue: quando o saldo sai, se ninguém contestar', () => {
    const p = pix('ADIANTAMENTO_LIBERADO', { saldoLiberavelApos: new Date(2026, 11, 23, 19, 0).toISOString() })
    assert.equal(passo(frete('ENTREGUE'), p).frase, 'Entregue. Os R$ 3.060 saem depois de 23/12, às 19h00, se ninguém contestar.')
    assert.equal(passo(frete('ENTREGUE'), p, false, new Date(2026, 11, 23, 20, 0).getTime()).frase, 'Entregue. O prazo de contestação acabou: os R$ 3.060 estão a caminho da sua conta.')
    assert.equal(passo(frete('ENTREGUE'), pix('ADIANTAMENTO_LIBERADO')).frase, 'Entregue. Os R$ 3.060 saem depois do prazo de contestação.')
    assert.equal(passo(frete('ENTREGUE'), pix('PENDENTE')).frase, 'Entrega registrada, mas o Pix deste frete ainda não foi pago.')
    assert.equal(passo(frete('ENTREGUE'), null).frase, 'Entrega registrada.')
  })
  it('contestação decidida: quanto é dele, sem falar em contestar de novo', () => {
    const p = pix('ADIANTAMENTO_LIBERADO', { valorSaldo: 200.5, valorDevolucao: 119.5, saldoLiberavelApos: new Date(2026, 11, 23, 19, 0).toISOString() })
    assert.equal(passo(frete('ENTREGUE'), p).frase, 'A contestação foi decidida. Os R$ 200,50 que ficaram com você saem depois de 23/12, às 19h00.')
    assert.equal(passo(frete('ENTREGUE'), p, false, new Date(2026, 11, 23, 20, 0).getTime()).frase, 'A contestação foi decidida. Os R$ 200,50 que ficaram com você estão a caminho da sua conta.')
    assert.equal(passo(frete('ENTREGUE'), { ...p, valorSaldo: 0 }).frase, 'A contestação foi decidida, e o saldo voltou para quem pagou.')
  })
  it('contestado: quanto fica parado', () =>
    assert.equal(passo(frete('ENTREGUE'), pix('ADIANTAMENTO_LIBERADO', { saldoBloqueado: true })).frase, 'A entrega foi contestada. Os R$ 3.060 ficam parados até a decisão.'))
  it('pago: soma só o que saiu para ele, não o que voltou', () => {
    assert.equal(passo(frete('PAGO'), pix('LIBERADO')).frase, 'Frete pago. Os R$ 5.100 já estão na sua conta.')
    assert.equal(passo(frete('PAGO'), pix('LIBERADO', { valorSaldo: 0, valorDevolucao: 3060 })).frase, 'Frete pago. Os R$ 2.040 já estão na sua conta.')
    assert.equal(passo(frete('PAGO'), pix('LIBERADO', { valorAdiantamento: 0, valorSaldo: 0, valorDevolucao: 5100 })).frase, 'Frete encerrado.')
  })
  it('avisa da selfie antes de ele carregar', () => {
    const f = frete('ACEITO', { exigirRostoNaSaida: true })
    assert.match(passo(f, pix('RETIDO'), true).ajuda ?? '', /selfie/)
  })
})

describe('link do mapa', () => {
  const lugar = (e: Partial<Frete['coleta']>) => ({ enderecoCompleto: null, cidade: 'Santos', uf: 'SP', latitude: null, longitude: null, ...e }) as Frete['coleta']
  it('vai pelo endereço escrito, que tem número; a coordenada pode ser só o centro do CEP', () =>
    assert.equal(linkMapa(lugar({ enderecoCompleto: 'Av. Ana Costa, 120, Santos/SP', latitude: -23.9, longitude: -46.3 })), 'https://www.google.com/maps/dir/?api=1&destination=Av.%20Ana%20Costa%2C%20120%2C%20Santos%2FSP'))
  it('sem endereço, a coordenada; sem as duas, a cidade', () => {
    assert.equal(linkMapa(lugar({ latitude: -23.9, longitude: -46.3 })), 'https://www.google.com/maps/dir/?api=1&destination=-23.9%2C-46.3')
    assert.equal(linkMapa(lugar({})), 'https://www.google.com/maps/dir/?api=1&destination=Santos%2FSP')
  })
})

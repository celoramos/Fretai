import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { verificarData } from '../src/api/demo/calendario.ts'
import { documentos } from '../src/api/demo/cadastros.ts'
import { calcular, montarFrete, pedir, pendenciaDaConta } from '../src/api/demo/regras.ts'
import { cobrancasEstadia, data, frete, fretes, M1, perfisMotorista } from '../src/api/demo/semente.ts'
import { estadiaDevida } from '../src/cobrancaDaEstadia.ts'

// O CI roda em UTC, onde um dia lido no fuso errado ainda parece certo. Quem usa o app está a oeste de lá.
process.env.TZ = 'America/Sao_Paulo'

const cidade = { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: 'Santos', uf: 'SP', pontoReferencia: null, enderecoCompleto: null, latitude: null, longitude: null }

describe('os dados da demonstração', () => {
  it('o dia da coleta diz se é feriado ou domingo, em qualquer data', () => {
    const em = (dataColeta: string) => { const f = frete({ id: 'x', coleta: cidade, entrega: cidade, dataColeta }); return [f.feriado, f.nomeFeriado, f.domingo] }
    assert.deepEqual(em('2026-12-25'), [true, 'Natal', false])
    assert.deepEqual(em('2026-12-26'), [false, null, false])
    assert.deepEqual(em('2026-12-27'), [false, null, true])
    assert.deepEqual(em('2026-11-15'), [true, 'Proclamação da República', true])
  })

  it('nenhum frete da semente contradiz a própria data', () => {
    for (const f of fretes) {
      const dia = verificarData(f.dataColeta)
      assert.deepEqual([f.feriado, f.nomeFeriado, f.domingo], [dia.feriado, dia.nomeFeriado, dia.domingo], `${f.id} em ${f.dataColeta}`)
      assert.equal(Number(f.adicionalFeriado) > 0, dia.feriado && f.valor != null, `${f.id}: adicional`)
      assert.equal(f.valorTotal, f.valor == null ? null : f.valor + (f.adicionalFeriado ?? 0), `${f.id}: total`)
    }
  })

  it('feriado soma 13,5% ao valor, seja frete da semente, publicado, editado ou pedido', () => {
    const preco = (f: { adicionalFeriado?: number | null; valorTotal?: number | null }) => [f.adicionalFeriado, f.valorTotal]
    const daSemente = (dataColeta: string, valor: number | null) => preco(frete({ id: 'x', coleta: cidade, entrega: cidade, dataColeta, valor }))
    assert.deepEqual(daSemente('2026-12-25', 2250), [303.75, 2553.75])
    assert.deepEqual(daSemente('2026-12-25', 99.99), [13.5, 113.49])
    assert.deepEqual(daSemente('2026-12-26', 2250), [0, 2250], 'fora de feriado a API devolve zero, não vazio')
    assert.deepEqual(daSemente('2026-12-25', null), [0, null])

    const corpo = { coleta: { cep: '13069-380' }, entrega: { cep: '20040-002' }, dataColeta: '2027-01-01', valor: 1000, veiculosAceitos: ['CARRETA'] }
    assert.deepEqual(preco(montarFrete(corpo)), [135, 1135])
    assert.deepEqual(preco(montarFrete({ ...corpo, dataColeta: '2027-01-04' }, frete({ id: 'x', coleta: cidade, entrega: cidade, dataColeta: '2027-01-01', valor: 1000 }))), [0, 1000])
    assert.deepEqual(preco(pedir(corpo)), [135, 1135])
  })

  it('o piso só existe para as cargas e os eixos que a tabela da ANTT tem', () => {
    const piso = (tipoCargaAntt: string, numeroEixos: number) => calcular({ distanciaKm: 430, consumoKmPorLitro: 1, precoDieselLitro: 1, tipoCargaAntt, numeroEixos }).resultado?.piso
    assert.ok(piso('CARGA_GERAL', 5))
    assert.equal(piso('CARGA_GERAL', 8), null)
    assert.equal(piso('CONTEINERIZADA', 2), null)
    assert.equal(piso('GRANEL_PRESSURIZADA', 4), null)
  })

  it('a estadia tem um frete por pagar e um já pago, e só cobra quem deve', () => {
    const devem = fretes.filter((f) => estadiaDevida(f) > 0)
    const pagas = devem.filter((f) => cobrancasEstadia.some((c) => c.freteId === f.id && c.valor === estadiaDevida(f)))
    assert.ok(pagas.length > 0 && pagas.length < devem.length)
    assert.ok(devem.some((f) => f.cliente) && devem.some((f) => f.empresa), 'as duas telas de quem contratou têm o que mostrar')
    for (const c of cobrancasEstadia) assert.ok(devem.some((f) => f.id === c.freteId), c.freteId)
    for (const f of devem) {
      const soma = (f.estadia?.coleta?.valor ?? 0) + (f.estadia?.entrega?.valor ?? 0)
      assert.equal(f.estadia?.total, soma, f.id)
      const folga = Date.parse(f.concluidoEm ?? '') - Date.parse(f.estadia?.entrega?.saida ?? '')
      assert.ok(Math.abs(folga) < 60_000, `${f.id}: a entrega fecha a conta`)
    }
  })

  it('a conta só fecha sem frete em aberto, e o aviso diz qual é', () => {
    const daCliente = fretes.filter((f) => f.cliente)
    const antes = daCliente.map((f) => f.status)
    assert.match(pendenciaDaConta('CLIENTE') ?? '', /^Você tem um frete em aberto, .+ → .+\. Espere terminar ou cancele, e aí feche a conta\.$/)
    daCliente.forEach((f) => { f.status = f.status === 'PUBLICADO' ? 'CANCELADO' : 'PAGO' })
    assert.equal(pendenciaDaConta('CLIENTE'), null)
    assert.ok(pendenciaDaConta('EMPRESA'), 'os fretes de um não prendem o outro')
    daCliente.forEach((f, i) => { f.status = antes[i] })
  })

  it('documento que o perfil diz conferido existe, conferido e dentro da validade', () => {
    for (const m of Object.values(perfisMotorista)) {
      for (const tipo of m.documentosVerificados) {
        assert.ok(documentos.some((d) => d.motoristaId === m.id && d.tipo === tipo && d.verificado && !(d.validoAte && d.validoAte < data(0))), `${m.nome}: ${tipo}`)
      }
    }
  })

  it('e no cofre de quem entra na demonstração ele também aparece', () => {
    const noCofre = documentos.filter((d) => d.motoristaId === M1 && d.freteId == null && d.verificado).map((d) => d.tipo as string)
    assert.deepEqual(perfisMotorista[M1].documentosVerificados.filter((t) => !noCofre.includes(t)), [])
  })
})

describe('o calendário da demonstração', () => {
  it('diz quanto o feriado soma, como a API', () => {
    assert.equal(verificarData('2026-12-25').adicionalPercentual, 13.5)
    assert.equal(verificarData('2026-12-28').adicionalPercentual, null)
  })
})

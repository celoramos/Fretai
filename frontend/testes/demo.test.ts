import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { verificarData } from '../src/api/demo/calendario.ts'
import { documentos } from '../src/api/demo/cadastros.ts'
import { data, frete, fretes, M1, perfisMotorista } from '../src/api/demo/semente.ts'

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
    }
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

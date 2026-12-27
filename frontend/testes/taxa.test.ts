import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { comTaxa, devolvidoDoFrete, fraseDaTaxa, lerTaxa } from '../src/taxa.ts'

const espacoComum = (t: string | null) => t?.replaceAll('\u00a0', ' ')

describe('a taxa do Fretaí', () => {
  it('soma ao que quem contrata paga, ao centavo como na API', () => {
    assert.deepEqual(comTaxa(10000, 3), { taxa: 300, total: 10300 })
    assert.deepEqual(comTaxa(250, 15), { taxa: 37.5, total: 287.5 })
    assert.deepEqual(comTaxa(283.75, 15), { taxa: 42.56, total: 326.31 })
    assert.deepEqual(comTaxa(1, 0.5), { taxa: 0.01, total: 1.01 }, 'meio centavo sobe, como o HALF_UP')
    assert.deepEqual(comTaxa(33.34, 2.25), { taxa: 0.75, total: 34.09 })
  })

  it('sem taxa ou sem valor não há o que somar, e nada aparece na tela', () => {
    for (const [valor, taxa] of [[10000, 0], [10000, null], [10000, undefined], [0, 3], [Number.NaN, 3], [null, 3]] as const) {
      assert.equal(comTaxa(valor, taxa), null, `${valor} com ${taxa}`)
      assert.equal(fraseDaTaxa(valor, taxa), null)
    }
  })

  it('diz quanto é, a porcentagem e o total do Pix', () => {
    assert.equal(espacoComum(fraseDaTaxa(10000, 2.5)), 'Mais R$ 250 de taxa do Fretaí (2,5%). Total no Pix: R$ 10.250.')
  })

  it('o motorista vê voltar só o frete: a taxa não era dele', () => {
    assert.equal(devolvidoDoFrete({ valorTotal: 10000, valorDevolucao: 10300 }), 10000)
    assert.equal(devolvidoDoFrete({ valorTotal: 10000, valorDevolucao: 420 }), 420)
    assert.equal(devolvidoDoFrete({ valorTotal: 10000, valorDevolucao: 0 }), 0)
  })
})

describe('a taxa que vem da configuração', () => {
  it('vazia é ainda não decidida; zero é decidida', () => {
    assert.equal(lerTaxa(undefined, 'X'), null)
    assert.equal(lerTaxa(' ', 'X'), null)
    assert.equal(lerTaxa('0', 'X'), 0)
    assert.equal(lerTaxa('2.5', 'X'), 2.5)
    assert.equal(lerTaxa(' 15 ', 'X'), 15)
  })

  it('valor que não dá para usar para o build e diz qual é', () => {
    for (const ruim of ['3,5', '3%', 'tres', '-1', '101', '2.555']) assert.throws(() => lerTaxa(ruim, 'FRETAI_TAXA_EMPRESA'), /FRETAI_TAXA_EMPRESA/, ruim)
  })
})

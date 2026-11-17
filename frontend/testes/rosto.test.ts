import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ehIdentidadeNecessaria, textoSituacao } from '../src/rosto.ts'

describe('situação do cadastro facial', () => {
  it('cada status vira o texto que o motorista lê', () => {
    assert.equal(textoSituacao('APROVADA'), 'Rosto conferido')
    assert.equal(textoSituacao('EM_REVISAO'), 'Em revisão')
    assert.equal(textoSituacao('RECUSADA'), 'Recusado')
    assert.equal(textoSituacao('NENHUMA'), 'Rosto não conferido')
  })
})

describe('erro de rosto não conferido', () => {
  const erroDaApi = (codigo?: string) =>
    Object.assign(new Error('falhou'), { problema: { title: 't', detail: 'd', status: 422, codigo } })

  it('reconhece o código IDENTIDADE_NECESSARIA', () => {
    assert.equal(ehIdentidadeNecessaria(erroDaApi('IDENTIDADE_NECESSARIA')), true)
  })

  it('outros erros não são', () => {
    assert.equal(ehIdentidadeNecessaria(erroDaApi('CADASTRO_NECESSARIO')), false)
    assert.equal(ehIdentidadeNecessaria(erroDaApi()), false)
    assert.equal(ehIdentidadeNecessaria(new Error('rede')), false)
    assert.equal(ehIdentidadeNecessaria('texto'), false)
    assert.equal(ehIdentidadeNecessaria(null), false)
  })
})

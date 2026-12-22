import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ehIdentidadeNecessaria, resumoDoRosto, textoSituacao } from '../src/rosto.ts'

describe('situação do cadastro facial', () => {
  it('cada status vira o texto que o motorista lê', () => {
    assert.equal(textoSituacao('APROVADA'), 'Rosto conferido')
    assert.equal(textoSituacao('EM_REVISAO'), 'Em revisão')
    assert.equal(textoSituacao('RECUSADA'), 'Recusado')
    assert.equal(textoSituacao('NENHUMA'), 'Rosto não conferido')
  })
})

describe('o que a conferência automática achou, para o administrador', () => {
  it('bateu, não bateu e sem rosto na CNH são três respostas diferentes', () => {
    assert.equal(resumoDoRosto({ rostoBateu: true, similaridade: 0.82 }), 'A selfie bateu com a foto da CNH.')
    assert.equal(resumoDoRosto({ rostoBateu: false, similaridade: 0.31 }), 'A conferência automática não passou: compare as fotos com atenção.')
    assert.equal(resumoDoRosto({ rostoBateu: false, similaridade: null }), 'Não achamos rosto na foto da CNH.')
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

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { mensagemErroCamera } from '../src/rosto.ts'

describe('quando a câmera não abre, o motorista lê o porquê', () => {
  it('permissão negada manda liberar no navegador', () => {
    assert.equal(mensagemErroCamera('NotAllowedError'), 'Libere a câmera nas configurações do navegador para tirar a selfie.')
  })

  it('sem câmera da frente, pede outro celular', () => {
    const texto = 'Este aparelho não tem câmera frontal disponível. Use outro celular.'
    assert.equal(mensagemErroCamera('NotFoundError'), texto)
    assert.equal(mensagemErroCamera('OverconstrainedError'), texto)
  })

  it('página sem endereço seguro não abre câmera nenhuma', () => {
    const texto = 'O navegador só abre a câmera no endereço seguro do Fretaí (https). Abra o app por ele.'
    assert.equal(mensagemErroCamera('NotSupportedError'), texto)
    assert.equal(mensagemErroCamera('SecurityError'), texto)
  })

  it('qualquer outra falha pede para tentar de novo', () => {
    assert.equal(mensagemErroCamera('NotReadableError'), 'Não deu para abrir a câmera. Tente de novo.')
    assert.equal(mensagemErroCamera(''), 'Não deu para abrir a câmera. Tente de novo.')
  })
})

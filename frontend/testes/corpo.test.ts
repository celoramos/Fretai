import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { lerCorpo } from '../src/api/corpo.ts'

describe('corpo da resposta da API', () => {
  it('lê o JSON', async () => {
    assert.deepEqual(await lerCorpo(Response.json({ id: 'f1' })), { id: 'f1' })
  })

  it('deu certo sem corpo não é erro: 204 e também 202, o da contestação pelo código', async () => {
    assert.equal(await lerCorpo(new Response(null, { status: 204 })), undefined)
    assert.equal(await lerCorpo(new Response('', { status: 202 })), undefined)
  })
})

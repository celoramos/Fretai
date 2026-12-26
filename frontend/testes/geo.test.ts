/// <reference lib="dom" />
import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { longeDaEntrega, posicaoAtual } from '../src/geo.ts'

/** Um GPS como o do navegador: devolve a leitura guardada enquanto ela for mais nova que maximumAge. */
function aparelho() {
  let real = { latitude: -12.97, longitude: -38.5 }
  let guardada: { onde: typeof real; quando: number } | null = null
  return {
    andarAte: (latitude: number, longitude: number) => { real = { latitude, longitude } },
    getCurrentPosition(ok: PositionCallback, _erro: PositionErrorCallback, opcoes: PositionOptions = {}) {
      if (!guardada || Date.now() - guardada.quando >= (opcoes.maximumAge ?? 0)) guardada = { onde: real, quando: Date.now() }
      ok({ coords: { ...guardada.onde, accuracy: 10 }, timestamp: guardada.quando } as GeolocationPosition)
    },
  }
}

describe('posicaoAtual: onde o aparelho está agora', () => {
  let gps = aparelho()
  beforeEach(() => {
    gps = aparelho()
    Object.defineProperty(globalThis, 'navigator', { value: { geolocation: gps }, configurable: true })
    Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true })
  })

  it('"Tentar de novo" depois de andar até o endereço lê a posição nova, e não a que foi recusada', async () => {
    assert.equal((await posicaoAtual()).lat, -12.97)
    gps.andarAte(-22.903, -47.0607)
    const segunda = await posicaoAtual()
    assert.deepEqual([segunda.lat, segunda.lng], [-22.903, -47.0607])
  })
})

describe('longe da entrega', () => {
  it('com o número no mapa, o limite é 500 m, o mesmo da API', () => {
    assert.equal(longeDaEntrega(0.49, 0), false)
    assert.equal(longeDaEntrega(0.51, 0), true)
    assert.equal(longeDaEntrega(0.51, undefined), true)
  })

  it('com o endereço aproximado, soma a folga que a API mandou', () => {
    assert.equal(longeDaEntrega(3, 10), false)
    assert.equal(longeDaEntrega(12, 10), true)
  })

  it('sem o ponto da entrega, não há o que conferir', () => {
    assert.equal(longeDaEntrega(null, null), false)
  })
})

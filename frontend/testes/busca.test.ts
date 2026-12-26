import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Frete, FreteEncontrado } from '../src/api/tipos'
import { faltaParaOPiso, fatiaDaEstrada, lerBusca, ordenar, reaisPorKm, rotaCurta } from '../src/busca.ts'

const ponta = (cidade: string, bairro: string | null = null) => ({ cidade, bairro, uf: 'SP' }) as Frete['coleta']
const frete = (f: Partial<Frete>): Frete => ({
  id: 'f', valor: 1000, valorTotal: null, valorACombinar: false, distanciaKm: 100, preco: null, cliente: null,
  coleta: ponta('Campinas'), entrega: ponta('Santos'), ...f,
}) as Frete
const achado = (id: string, distanciaOrigemKm: number, f: Partial<Frete> = {}): FreteEncontrado => ({ distanciaOrigemKm, frete: frete({ id, ...f }) })
const golpe = { pisoMinimo: null, eixosConsiderados: null, coeficientesDeExemplo: null, abaixoDoPiso: false, acimaDaMedia: true, mediaRotaPorKm: 5 }
const ids = (l: FreteEncontrado[]) => l.map((a) => a.frete.id).join(' ')
const leva = () => true

describe('R$ por km', () => {
  it('usa o total, que já soma o adicional de feriado', () => assert.equal(reaisPorKm(frete({ valor: 1000, valorTotal: 1200 })), 12))
  it('não existe sem valor, a combinar ou sem distância', () => {
    assert.equal(reaisPorKm(frete({ valor: null })), null)
    assert.equal(reaisPorKm(frete({ valorACombinar: true })), null)
    assert.equal(reaisPorKm(frete({ distanciaKm: null })), null)
    assert.equal(reaisPorKm(frete({ distanciaKm: 0 })), null)
  })
})

describe('ordem da busca', () => {
  const lista = [achado('perto', 1, { valor: 500 }), achado('longe', 20, { valor: 900 }), achado('curto', 9, { valor: 700, distanciaKm: 50 })]
  it('por R$ por km, o que paga mais por quilômetro vem primeiro', () => assert.equal(ids(ordenar(lista, 'km', leva)), 'curto longe perto'))
  it('por valor, o maior vem primeiro', () => assert.equal(ids(ordenar(lista, 'valor', leva)), 'longe curto perto'))
  it('por distância, o mais perto vem primeiro', () => assert.equal(ids(ordenar(lista, 'perto', leva)), 'perto curto longe'))
  it('empate fica com o mais perto', () => assert.equal(ids(ordenar([achado('b', 9), achado('a', 2)], 'km', leva)), 'a b'))
  it('a combinar vai para o fim da ordem de dinheiro, mas não da de distância', () => {
    const com = [achado('combinar', 0.5, { valorACombinar: true }), ...lista]
    assert.equal(ids(ordenar(com, 'km', leva)), 'curto longe perto combinar')
    assert.equal(ids(ordenar(com, 'valor', leva)), 'longe curto perto combinar')
    assert.equal(ids(ordenar(com, 'perto', leva)), 'combinar perto curto longe')
  })
  it('valor muito acima da média é golpe comum: nunca abre a lista', () => {
    const com = [achado('golpe', 0.1, { valor: 9000, preco: golpe }), ...lista]
    assert.equal(ids(ordenar(com, 'km', leva)), 'curto longe perto golpe')
    assert.equal(ids(ordenar(com, 'valor', leva)), 'longe curto perto golpe')
    assert.equal(ids(ordenar(com, 'perto', leva)), 'perto curto longe golpe')
  })
  it('o que nenhum veículo dele leva fica por último, até depois do golpe', () => {
    const com = [achado('golpe', 0.1, { valor: 9000, preco: golpe }), ...lista]
    assert.equal(ids(ordenar(com, 'km', (f) => f.id !== 'curto')), 'longe perto golpe curto')
  })
  it('não mexe na lista que recebeu', () => {
    const antes = ids(lista)
    ordenar(lista, 'valor', leva)
    assert.equal(ids(lista), antes)
  })
})

describe('a estrada da lista', () => {
  it('segue a distância: o mais longo ocupa tudo, a metade ocupa metade', () => {
    assert.equal(fatiaDaEstrada(430, 430), 1)
    assert.equal(fatiaDaEstrada(215, 430), 0.5)
  })
  it('sem distância não inventa um comprimento', () => assert.equal(fatiaDaEstrada(null, 430), 0))
})

describe('piso ANTT', () => {
  const preco = { ...golpe, acimaDaMedia: false, pisoMinimo: 2380, abaixoDoPiso: true }
  it('diz quanto falta em reais', () => assert.equal(faltaParaOPiso(preco, 2100), 280))
  it('não falta nada no piso, acima dele ou sem piso calculado', () => {
    assert.equal(faltaParaOPiso({ ...preco, abaixoDoPiso: false }, 2380), null)
    assert.equal(faltaParaOPiso(null, 2100), null)
    assert.equal(faltaParaOPiso({ ...preco, pisoMinimo: null }, 2100), null)
    assert.equal(faltaParaOPiso(preco, null), null)
  })
})

describe('a rota em uma linha', () => {
  it('entre cidades, as cidades', () => assert.equal(rotaCurta(frete({ coleta: ponta('Campinas', 'Cambuí'), entrega: ponta('Sorocaba', 'Centro') })), 'Campinas para Sorocaba'))
  it('dentro da mesma cidade, os bairros', () => assert.equal(rotaCurta(frete({ coleta: ponta('Campinas', 'Cambuí'), entrega: ponta('Campinas', 'Taquaral') })), 'Cambuí para Taquaral'))
  it('mesma cidade e um bairro faltando: a cidade, sem repetir', () => assert.equal(rotaCurta(frete({ coleta: ponta('Campinas'), entrega: ponta('Campinas', 'Taquaral') })), 'Campinas para Taquaral'))
})

describe('de onde a busca sai', () => {
  const ler = (url: string, base: { cep: string | null; raioKm: number | null } | null = null) => lerBusca(new URLSearchParams(url), base)

  it('sem nada escolhido, usa o CEP e o raio do perfil', () => {
    const b = ler('', { cep: '41810-000', raioKm: 50 })
    assert.deepEqual([b.origem.cep, b.raio, b.gps], ['41810-000', 50, false])
  })

  it('o que a pessoa escolheu na tela vale mais que o perfil', () => {
    const b = ler('cep=13069-380&raio=10', { cep: '41810-000', raioKm: 50 })
    assert.deepEqual([b.origem.cep, b.raio], ['13069-380', 10])
  })

  it('com o GPS ligado, o CEP do perfil não entra', () => {
    const b = ler('lat=-12.9&lng=-38.4', { cep: '41810-000', raioKm: 50 })
    assert.deepEqual([b.origem.cep, b.gps], ['', true])
  })

  it('perfil sem base, ou com raio que a tela não tem: 25 km e a pergunta de onde sai', () => {
    assert.deepEqual([ler('').origem.cep, ler('').raio], ['', 25])
    assert.equal(ler('', { cep: null, raioKm: 300 }).raio, 25)
  })
})

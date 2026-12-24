import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Frete, PerfilMotorista, Proposta } from '../src/api/tipos.ts'
import { compararPropostas, documentosDe } from '../src/propostas.ts'

const deEmpresa = { empresa: { id: 'e1' }, valor: 4850, valorTotal: 4850, valorACombinar: false } as unknown as Frete
const proposta = (id: string, valor: number) => ({ id, valor, motorista: { id: `m-${id}`, nome: id } }) as unknown as Proposta
const perfil = (id: string, habilitadoAntt: boolean, mediaNotas: number | null = null, documentosVerificados = ['CNH', 'CRLV']) =>
  [`m-${id}`, { habilitadoAntt, mediaNotas, documentosVerificados } as PerfilMotorista] as const
const ids = (lista: { proposta: Proposta }[]) => lista.map((c) => c.proposta.id)

describe('comparar as propostas de um frete', () => {
  it('quem pode fechar vem primeiro, do menor valor para o maior; quem não pode vai para o fim', () => {
    const c = compararPropostas(deEmpresa, [proposta('a', 4850), proposta('b', 4600), proposta('c', 4390), proposta('d', 4500)],
      Object.fromEntries([perfil('a', false), perfil('b', true), perfil('c', false), perfil('d', true)]))
    assert.deepEqual(ids(c), ['d', 'b', 'c', 'a'])
    assert.deepEqual(c.map((x) => x.podeFechar), [true, true, false, false])
  })

  it('a diferença é dita em relação ao que a empresa ofereceu', () => {
    const c = compararPropostas(deEmpresa, [proposta('a', 4600), proposta('b', 4850), proposta('c', 5000)], {})
    assert.deepEqual(c.map((x) => x.diferenca), ['R$ 250 a menos', 'igual à sua oferta', 'R$ 150 a mais'])
  })

  it('o adicional de feriado faz parte da oferta', () => {
    const feriado = { ...deEmpresa, valor: 1000, valorTotal: 1200 } as Frete
    assert.equal(compararPropostas(feriado, [proposta('a', 1200)], {})[0].diferenca, 'igual à sua oferta')
    assert.equal(compararPropostas({ ...feriado, valorTotal: 1135.5 } as Frete, [proposta('a', 1135)], {})[0].diferenca, 'R$ 0,50 a menos')
  })

  it('num frete a combinar não há oferta para comparar', () => {
    const combinar = { ...deEmpresa, valor: null, valorTotal: null, valorACombinar: true } as Frete
    assert.equal(compararPropostas(combinar, [proposta('a', 4600)], {})[0].diferenca, null)
  })

  it('os destaques só aparecem com duas propostas que podem fechar, e nunca em quem não pode', () => {
    const um = compararPropostas(deEmpresa, [proposta('a', 4600), proposta('b', 4390)], Object.fromEntries([perfil('a', true, 4.6), perfil('b', false, 5)]))
    assert.deepEqual(um.map((x) => x.destaques), [[], []])
    const dois = compararPropostas(deEmpresa, [proposta('a', 4600), proposta('b', 4700), proposta('c', 4000)],
      Object.fromEntries([perfil('a', true, 4.6), perfil('b', true, 4.9), perfil('c', false, 5)]))
    assert.deepEqual(dois.map((x) => x.destaques), [['Menor valor'], ['Melhor nota'], []])
  })

  it('valores ou notas empatados não elegem ninguém', () => {
    const c = compararPropostas(deEmpresa, [proposta('a', 4600), proposta('b', 4600)], Object.fromEntries([perfil('a', true, 4.8), perfil('b', true, 4.8)]))
    assert.deepEqual(c.map((x) => x.destaques), [[], []])
  })
})

describe('os documentos do motorista numa frase', () => {
  it('diz o que falta pelo nome, e só isso', () => {
    assert.deepEqual(documentosDe({ documentosVerificados: ['CNH', 'CRLV'] }), { texto: 'CNH e CRLV conferidos', falta: false })
    assert.deepEqual(documentosDe({ documentosVerificados: ['CNH'] }), { texto: 'Falta conferir o CRLV', falta: true })
    assert.deepEqual(documentosDe({ documentosVerificados: ['CRLV'] }), { texto: 'Falta conferir a CNH', falta: true })
    assert.deepEqual(documentosDe({ documentosVerificados: [] }), { texto: 'Falta conferir a CNH e o CRLV', falta: true })
  })
})

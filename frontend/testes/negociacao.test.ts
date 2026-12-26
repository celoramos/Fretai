import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { Frete, Habilitacao, PerfilMotorista, Proposta, StatusProposta } from '../src/api/tipos.ts'
import { adiantamentoInicial, aoAceitar, impedimentoParaNegociar, lerProposta, partesDoValor, podeFecharCom, propostaInicial, respostaDaProposta } from '../src/negociacao.ts'

const deEmpresa = { empresa: { id: 'e1' }, cliente: null } as unknown as Frete
const deCliente = { empresa: null, cliente: { id: 'c1' } } as unknown as Frete
const perfil = (habilitadoAntt: boolean) => ({ habilitadoAntt }) as PerfilMotorista
const lista = (faltando: Record<string, string>): Habilitacao => ({
  habilitado: Object.keys(faltando).length === 0,
  requisitos: [
    ...Object.entries(faltando).map(([codigo, rotulo]) => ({ codigo, rotulo, atendido: false })),
    ...['CNH', 'ROSTO'].filter((c) => !(c in faltando)).map((codigo) => ({ codigo, rotulo: codigo, atendido: true })),
  ],
})

describe('quem contratou pode fechar com este motorista?', () => {
  it('frete de empresa pede a habilitação ANTT; o de pessoa física, não', () => {
    assert.equal(podeFecharCom(deEmpresa, perfil(true)), true)
    assert.equal(podeFecharCom(deEmpresa, perfil(false)), false)
    assert.equal(podeFecharCom(deCliente, perfil(false)), true)
  })

  it('sem o perfil carregado, não inventa um impedimento: a API confere no aceite', () => {
    assert.equal(podeFecharCom(deEmpresa, undefined), true)
  })
})

describe('o que impede o motorista de negociar, dito antes de ele tentar', () => {
  it('nada a dizer com tudo em dia, ou quando não deu para consultar', () => {
    assert.equal(impedimentoParaNegociar(deEmpresa, lista({}), 'APROVADA'), null)
    assert.equal(impedimentoParaNegociar(deEmpresa, null, null), null)
  })

  it('sem rosto conferido, o caminho para conferir, em qualquer frete', () => {
    const i = impedimentoParaNegociar(deCliente, lista({ ROSTO: 'Rosto conferido' }), 'NENHUMA')
    assert.equal(i?.titulo, 'Falta conferir seu rosto')
    assert.equal(i?.acao, 'Conferir meu rosto')
    assert.equal(i?.para, '/motorista/perfil#rosto')
  })

  it('rosto recusado pede outra conferência; em revisão, só esperar', () => {
    const faltaRosto = lista({ ROSTO: 'Rosto conferido' })
    assert.equal(impedimentoParaNegociar(deCliente, faltaRosto, 'RECUSADA')?.acao, 'Conferir de novo')
    const revisao = impedimentoParaNegociar(deCliente, faltaRosto, 'EM_REVISAO')
    assert.equal(revisao?.titulo, 'Seu rosto está em revisão')
    assert.equal(revisao?.acao, null)
  })

  it('frete de empresa também pede o resto da lista, e diz o que falta', () => {
    const i = impedimentoParaNegociar(deEmpresa, lista({ RNTRC: 'RNTRC ativo', CHAVE_PIX: 'Chave Pix para receber' }), 'APROVADA')
    assert.equal(i?.titulo, 'Falta completar sua habilitação')
    assert.match(i?.texto ?? '', /RNTRC ativo; Chave Pix para receber/)
    assert.equal(i?.para, '/motorista/perfil#habilitacao')
  })

  it('frete de pessoa física não cobra a lista da ANTT', () => {
    assert.equal(impedimentoParaNegociar(deCliente, lista({ RNTRC: 'RNTRC ativo' }), 'APROVADA'), null)
  })

  it('rosto primeiro: é o que trava todos os fretes, e o resto da lista vem na mesma frase', () => {
    const i = impedimentoParaNegociar(deEmpresa, lista({ ROSTO: 'Rosto conferido', RNTRC: 'RNTRC ativo' }), 'NENHUMA')
    assert.equal(i?.titulo, 'Falta conferir seu rosto')
    assert.match(i?.texto ?? '', /RNTRC ativo/)
  })
})

describe('o valor da proposta: o que abre no campo é o que a API recebe', () => {
  it('oferta com centavos abre escrita em português e volta igual, nunca dez vezes maior', () => {
    assert.equal(propostaInicial(4850.5), '4.850,50')
    for (const oferta of [4850.5, 4186.48, 380, 12000, 0.99]) assert.equal(lerProposta(propostaInicial(oferta)).numero, oferta)
  })

  it('ponto digitado como decimal vale centavos; como milhar, vale milhar', () => {
    assert.equal(lerProposta('4850.5').numero, 4850.5)
    assert.equal(lerProposta('5.100').numero, 5100)
    assert.equal(lerProposta('R$ 5.100,75').numero, 5100.75)
  })

  it('frete a combinar abre vazio, e vazio ou zero não dá para enviar', () => {
    assert.equal(propostaInicial(null), '')
    for (const texto of ['', '0', 'abc']) assert.equal(lerProposta(texto).valido, false)
  })
})

describe('o que aconteceu com a minha proposta neste frete', () => {
  const proposta = (status: StatusProposta, criadaEm: string, freteId = 'f1') => ({ id: criadaEm, freteId, status, criadaEm, valor: 100 }) as Proposta

  it('esperando resposta', () => {
    const { minha, recusada } = respostaDaProposta([proposta('ENVIADA', '2026-12-24T10:00:00Z')], 'f1')
    assert.equal(minha?.status, 'ENVIADA')
    assert.equal(recusada, null)
  })

  it('recusada aparece como recusada, e não some como se nunca tivesse existido', () => {
    const { minha, recusada } = respostaDaProposta([proposta('RECUSADA', '2026-12-24T10:00:00Z')], 'f1')
    assert.equal(minha, null)
    assert.equal(recusada?.status, 'RECUSADA')
  })

  it('vale a última: recusou a primeira e a segunda espera, mostra a que espera', () => {
    const { minha, recusada } = respostaDaProposta([proposta('RECUSADA', '2026-12-24T10:00:00Z'), proposta('ENVIADA', '2026-12-24T11:00:00Z')], 'f1')
    assert.equal(minha?.status, 'ENVIADA')
    assert.equal(recusada, null)
  })

  it('recusada antes e retirada depois não fala mais de recusa', () => {
    assert.equal(respostaDaProposta([proposta('RETIRADA', '2026-12-24T11:00:00Z'), proposta('RECUSADA', '2026-12-24T10:00:00Z')], 'f1').recusada, null)
  })

  it('proposta de outro frete ou lista que não carregou: nada', () => {
    assert.deepEqual(respostaDaProposta([proposta('RECUSADA', '2026-12-24T10:00:00Z', 'f2')], 'f1'), { minha: null, recusada: null })
    assert.deepEqual(respostaDaProposta(undefined, 'f1'), { minha: null, recusada: null })
  })
})

describe('o adiantamento, antes de fechar', () => {
  const daEmpresa = { cliente: null, valorACombinar: false, adiantamentoAnunciado: 40 }
  const dePessoa = { cliente: { id: 'u', nome: 'Paula' }, valorACombinar: false, adiantamentoAnunciado: 0 }

  it('as duas partes somam o valor, no centavo', () => {
    assert.deepEqual(partesDoValor(4850, 40), { naSaida: 1940, naEntrega: 2910 })
    assert.deepEqual(partesDoValor(100.01, 30), { naSaida: 30, naEntrega: 70.01 })
    assert.deepEqual(partesDoValor(4850, 0), { naSaida: 0, naEntrega: 4850 })
  })
  it('a proposta abre com o adiantamento do anúncio', () => {
    assert.equal(adiantamentoInicial(daEmpresa), 40)
    assert.equal(adiantamentoInicial({ ...daEmpresa, adiantamentoAnunciado: 0 }), 0)
  })
  it('a combinar, o anúncio não disse nada: abre em 40%', () => {
    assert.equal(adiantamentoInicial({ ...daEmpresa, valorACombinar: true, adiantamentoAnunciado: 0 }), 40)
  })
  it('frete de pessoa física nunca leva adiantamento escondido', () => {
    assert.equal(adiantamentoInicial(dePessoa), 0)
    assert.equal(adiantamentoInicial({ ...dePessoa, valorACombinar: true }), 0)
  })
  it('quem aceita lê quanto sai em cada ponta', () => {
    assert.equal(aoAceitar(4850, 40), 'R$\u00a01.940 vão para você na saída e R$\u00a02.910 depois da entrega confirmada.')
    assert.equal(aoAceitar(4850, 0), 'O valor inteiro vai para você depois da entrega confirmada.')
    assert.equal(aoAceitar(4850, 100), 'O valor inteiro vai para você na saída.')
  })
})

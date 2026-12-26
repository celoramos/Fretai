import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { contar, digitarKg, faixaDoPeso, iniciais, lerReais, linkDeLigacao, reais, suportaPeso, telefone } from '../src/formato.ts'

describe('contar: o número com a palavra no singular ou no plural', () => {
  it('um é singular: "1 frete", nunca "1 fretes"', () => {
    assert.equal(contar(1, 'frete', 'fretes'), '1 frete')
    assert.equal(contar(1, 'frete concluído', 'fretes concluídos'), '1 frete concluído')
  })

  it('zero e dois em diante são plural', () => {
    assert.equal(contar(0, 'frete', 'fretes'), '0 fretes')
    assert.equal(contar(2, 'frete', 'fretes'), '2 fretes')
    assert.equal(contar(132, 'frete', 'fretes'), '132 fretes')
  })
})

describe('reais: os centavos aparecem quando existem', () => {
  it('valor inteiro continua sem ",00"', () => {
    assert.equal(reais(2250), '2.250')
    assert.equal(reais(0), '0')
  })

  it('valor quebrado mostra os dois centavos: é por ele que o frete fecha', () => {
    assert.equal(reais(2553.75), '2.553,75')
    assert.equal(reais(1702.5), '1.702,50')
    assert.equal(reais(0.05), '0,05')
  })

  it('a sobra de conta com vírgula, menor que um centavo, não vira ",00"', () => {
    assert.equal(reais(999.9999999), '1.000')
    assert.equal(reais(1000.0000001), '1.000')
    assert.equal(reais(1.1 + 2.2), '3,30')
  })
})

describe('telefone: os dígitos que a API guarda, de volta com o DDD entre parênteses', () => {
  it('celular de 11 dígitos e fixo de 10', () => {
    assert.equal(telefone('71988771234'), '(71) 98877-1234')
    assert.equal(telefone('1932104400'), '(19) 3210-4400')
  })

  it('tira o 55 da frente e aceita o que já veio com máscara', () => {
    assert.equal(telefone('5571988771234'), '(71) 98877-1234')
    assert.equal(telefone('+55 (71) 98877-1234'), '(71) 98877-1234')
  })

  it('o que não é telefone volta como veio, em vez de sair pela metade', () => {
    assert.equal(telefone('12345'), '12345')
    assert.equal(telefone(''), '')
  })
})

describe('iniciais do avatar', () => {
  it('primeiro e último nome; um nome só vira uma letra; vazio fica vazio', () => {
    assert.equal(iniciais('Juliana Matos'), 'JM')
    assert.equal(iniciais('João Batista Ferreira'), 'JF')
    assert.equal(iniciais('  paula  '), 'P')
    assert.equal(iniciais(null), '')
  })
})

describe('lerReais: número digitado do jeito brasileiro', () => {
  it('ponto de milhar, vírgula decimal e o R$ na frente', () => {
    assert.equal(lerReais('4.850'), 4850)
    assert.equal(lerReais('4850,50'), 4850.5)
    assert.equal(lerReais('R$ 27.000'), 27000)
    assert.equal(lerReais('1.234.567,89'), 1234567.89)
  })

  it('vazio não é zero: é ilegível', () => {
    assert.ok(Number.isNaN(lerReais('')))
    assert.ok(Number.isNaN(lerReais('   ')))
  })
})

describe('digitarKg: só os algarismos do peso, até cinco', () => {
  it('colar "30.000" com o ponto é 30000, e não 3000', () => {
    assert.equal(digitarKg('30.000'), '30000')
    assert.equal(digitarKg('30.000 kg'), '30000')
    assert.equal(digitarKg('14000'), '14000')
  })

  it('o sexto algarismo não entra', () => {
    assert.equal(digitarKg('300000'), '30000')
    assert.equal(digitarKg(''), '')
  })
})

describe('faixaDoPeso: o peso do pedido dito como a faixa escolhida', () => {
  it('o limite de cima pertence à faixa', () => {
    assert.equal(faixaDoPeso(200), 'Até 200 kg')
    assert.equal(faixaDoPeso(201), 'De 200 a 700 kg')
    assert.equal(faixaDoPeso(700), 'De 200 a 700 kg')
    assert.equal(faixaDoPeso(1500), 'De 700 kg a 1,5 t')
  })

  it('acima de 1,5 t, o peso em toneladas', () => {
    assert.equal(faixaDoPeso(2500), '2,5 t')
    assert.equal(faixaDoPeso(27000), '27 t')
  })
})

describe('suportaPeso: o teto de cada tamanho, igual ao CategoriaVeiculo.suporta da API', () => {
  it('utilitário até 700 kg, van até 1,5 t, caminhão sem teto; sem peso, não barra', () => {
    assert.equal(suportaPeso('UTILITARIO', 700), true)
    assert.equal(suportaPeso('UTILITARIO', 701), false)
    assert.equal(suportaPeso('VAN', 1500), true)
    assert.equal(suportaPeso('VAN', 1501), false)
    assert.equal(suportaPeso('CAMINHAO', 30000), true)
    assert.equal(suportaPeso('UTILITARIO', null), true)
  })
})

describe('linkDeLigacao: o botão disca o mesmo número que a tela mostra', () => {
  it('com ou sem o 55, com ou sem máscara, sai com o +55', () => {
    for (const t of ['71988771234', '(71) 98877-1234', '5571988771234', '+55 71 98877-1234'])
      assert.equal(linkDeLigacao(t), 'tel:+5571988771234')
    assert.equal(linkDeLigacao('(19) 3210-4400'), 'tel:+551932104400')
  })

  it('0800 e número curto são discados como estão: com +55 a ligação não completa', () => {
    assert.equal(linkDeLigacao('0800 777 1234'), 'tel:08007771234')
    assert.equal(linkDeLigacao('4004-1234'), 'tel:40041234')
  })
})

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CARROCERIAS, TIPOS_CAMINHAO } from '../src/formato.ts'
import { desenhoDaCarga, desenhoDoGuia, desenhoDoLugar } from '../src/frota/cenario.ts'
import type { Forma } from '../src/frota/traco.ts'
import { desenhoDoVeiculo, modeloDe, nomeDoVeiculo, veiculoDoFrete } from '../src/frota/veiculos.ts'
import type { Frete } from '../src/api/tipos.ts'

const todas = (formas: Forma[]): Forma[] => formas.flatMap((f) => (f.f === 'g' ? [f, ...todas(f.dentro)] : [f]))
const numeros = (f: Forma) => (f.f === 'path' ? (f.d.match(/-?[\d.]+/g) ?? []).map(Number) : Object.values(f).filter((v) => typeof v === 'number'))

function conferir(formas: Forma[], onde: string) {
  for (const f of todas(formas)) {
    assert.ok(!JSON.stringify(f).includes('NaN') && !JSON.stringify(f).includes('null') && !JSON.stringify(f).includes('undefined'), `${onde}: número quebrado em ${JSON.stringify(f)}`)
    assert.ok(numeros(f).every(Number.isFinite), `${onde}: número infinito`)
    if (f.f === 'rect') assert.ok(f.w > 0 && f.h > 0, `${onde}: retângulo virado do avesso ${JSON.stringify(f)}`)
    if (f.f === 'circle') assert.ok(f.r > 0, `${onde}: círculo sem raio`)
  }
}

describe('a frota desenhada', () => {
  for (const tipo of TIPOS_CAMINHAO) {
    it(`${tipo.rotulo}: ${tipo.eixos} eixos em qualquer carroceria`, () => {
      for (const c of CARROCERIAS) {
        const { largura, formas } = desenhoDoVeiculo({ tipo: tipo.valor, carroceria: c.valor })
        conferir(formas, `${tipo.rotulo} ${c.rotulo}`)
        assert.equal(todas(formas).filter((f) => f.f === 'g' && f.c === 'd-roda').length, tipo.eixos, `${tipo.rotulo} ${c.rotulo}`)
        // Nada passa da frente nem da traseira: o desenho é medido pelo comprimento do veículo.
        for (const f of todas(formas)) {
          if (f.f === 'rect') assert.ok(f.x >= -3 && f.x + f.w <= largura + 1, `${tipo.rotulo} ${c.rotulo}: ${JSON.stringify(f)} fora de 0..${largura}`)
          if (f.f === 'circle') assert.ok(f.x - f.r >= -3 && f.x + f.r <= largura + 1, `${tipo.rotulo} ${c.rotulo}: roda fora`)
        }
      }
    })
  }

  it('na mesma escala: do utilitário ao rodotrem, cada um maior que o anterior', () => {
    const l = (tipo: string) => desenhoDoVeiculo({ tipo, carroceria: 'BAU' }).largura
    const ordem = ['UTILITARIO', 'VAN', 'TRES_QUARTOS', 'TOCO', 'TRUCK', 'BITRUCK', 'CARRETA', 'CARRETA_LS', 'VANDERLEIA', 'BITREM', 'RODOTREM'].map(l)
    assert.deepEqual(ordem, [...ordem].sort((a, b) => a - b))
  })

  it('utilitário e van têm duas rodas à vista e não usam carroceria', () => {
    for (const tipo of ['UTILITARIO', 'VAN']) {
      const { formas } = desenhoDoVeiculo({ tipo, carroceria: 'SIDER' })
      conferir(formas, tipo)
      assert.equal(todas(formas).filter((f) => f.f === 'g' && f.c === 'd-roda').length, 2)
    }
  })

  it('tipo ou carroceria que o app não conhece vira um caminhão comum, e não uma tela quebrada', () => {
    conferir(desenhoDoVeiculo({ tipo: 'NOVO_TIPO', carroceria: 'OUTRA' }).formas, 'desconhecido')
  })
})

describe('qual veículo desenhar', () => {
  it('o cadastrado manda; sem tipo de caminhão, vale o tamanho', () => {
    assert.deepEqual(modeloDe({ categoria: 'CAMINHAO', tipo: 'CARRETA', carroceria: 'SIDER' }), { tipo: 'CARRETA', carroceria: 'SIDER' })
    assert.deepEqual(modeloDe({ categoria: 'VAN', tipo: null, carroceria: null }), { tipo: 'VAN', carroceria: 'BAU' })
    assert.deepEqual(modeloDe({ categoria: 'CAMINHAO', tipo: null, carroceria: null }), { tipo: 'TRES_QUARTOS', carroceria: 'BAU' })
  })

  const frete = (f: Partial<Frete>) => ({ veiculo: null, categoriaVeiculo: null, veiculosAceitos: [], carroceriasAceitas: [], ...f }) as Frete

  it('no frete: o do motorista, senão o primeiro aceito, senão o tamanho pedido', () => {
    const carreta = { categoria: 'CAMINHAO', tipo: 'CARRETA', carroceria: 'SIDER' } as Frete['veiculo']
    assert.equal(veiculoDoFrete(frete({ veiculo: carreta, veiculosAceitos: ['TRUCK'] })).tipo, 'CARRETA')
    assert.deepEqual(veiculoDoFrete(frete({ veiculosAceitos: ['TRUCK', 'TOCO'], carroceriasAceitas: ['GRANELEIRO'] })), { tipo: 'TRUCK', carroceria: 'GRANELEIRO' })
    assert.equal(veiculoDoFrete(frete({ categoriaVeiculo: 'VAN' })).tipo, 'VAN')
    assert.equal(veiculoDoFrete(frete({ categoriaVeiculo: 'UTILITARIO' })).tipo, 'UTILITARIO')
  })

  it('o nome para o leitor de tela', () => {
    assert.equal(nomeDoVeiculo({ tipo: 'CARRETA', carroceria: 'SIDER' }), 'Carreta, sider')
    assert.equal(nomeDoVeiculo({ tipo: 'VAN', carroceria: 'BAU' }), 'Van ou furgão')
  })
})

describe('lugares, cargas e guias de foto', () => {
  it('todos desenham sem número quebrado', () => {
    for (const l of ['doca', 'casa'] as const) conferir(desenhoDoLugar(l).formas, l)
    for (const c of ['MUDANCA', 'MOVEIS', 'CAIXAS', 'OBRA', 'OUTRO'] as const) conferir(desenhoDaCarga(c), c)
    for (const g of ['CNH', 'CRLV', 'ROSTO', 'CANHOTO'] as const) conferir(desenhoDoGuia(g), g)
  })
})

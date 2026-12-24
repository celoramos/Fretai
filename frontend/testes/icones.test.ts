import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { TRACOS } from '../src/icones/tracos.ts'

const src = join(import.meta.dirname, '../src')
const telas = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((a) => a.endsWith('.tsx')).map((a) => a.replaceAll('\\', '/'))
const ler = (arquivo: string) => readFileSync(join(src, arquivo), 'utf8')

/** Desenhos que não são ícone de traço: a marca, o G do Google (cores da marca deles), a frota e a estrada. */
const DESENHOS = ['icones/Icone.tsx', 'components/Marca.tsx', 'components/BotaoGoogle.tsx', 'components/Frota.tsx', 'components/Estrada.tsx']

describe('o conjunto de ícones', () => {
  for (const [nome, tracos] of Object.entries<readonly string[]>(TRACOS)) {
    it(`${nome}: traços que começam com M e só têm comandos de caminho`, () => {
      assert.ok(tracos.length > 0)
      for (const d of tracos) assert.match(d, /^M[\d\s.,a-zA-Z-]+$/)
      assert.ok(!tracos.includes('M0 0h24v24H0z'), 'a moldura invisível do Tabler não vem junto')
    })
  }

  it('é o único lugar com ícone: nenhuma tela desenha <svg> solto', () => {
    assert.deepEqual(telas.filter((a) => ler(a).includes('<svg') && !DESENHOS.includes(a)), [])
  })

  it('não guarda ícone que nenhuma tela usa', () => {
    // Só conta o nome que vai para um <Icone>: "telefone" e "estrela" também são palavras comuns no código.
    const usos = telas.flatMap((a) => ler(a).match(/<Icone [^>]*?nome=("[a-zA-Z]+"|\{[^}]*\})|\bicone: '[a-zA-Z]+'/g) ?? []).join('\n')
    assert.deepEqual(Object.keys(TRACOS).filter((n) => !usos.includes(`'${n}'`) && !usos.includes(`"${n}"`)), [])
  })
})

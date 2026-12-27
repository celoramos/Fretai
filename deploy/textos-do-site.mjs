// Põe no site os dados da empresa (frontend/src/empresa.json) e as taxas do .env, com os mesmos textos do app.
// Dado errado para a montagem aqui, antes de ir ao ar. Uso: node textos-do-site.mjs <index.html>
import { readFileSync, writeFileSync } from 'node:fs'
import empresa from '../frontend/src/empresa.json' with { type: 'json' }
import { preencherSite, problemasDaEmpresa } from '../frontend/src/lacunas.ts'
import { lerTaxa } from '../frontend/src/taxa.ts'

const problemas = problemasDaEmpresa(empresa)
if (problemas.length) throw new Error(`Corrija o frontend/src/empresa.json:\n - ${problemas.join('\n - ')}`)

const taxas = {
  empresa: lerTaxa(process.env.VITE_TAXA_EMPRESA, 'FRETAI_TAXA_EMPRESA'),
  pessoaFisica: lerTaxa(process.env.VITE_TAXA_PESSOA_FISICA, 'FRETAI_TAXA_PESSOA_FISICA'),
}
const arquivo = process.argv[2]
writeFileSync(arquivo, preencherSite(readFileSync(arquivo, 'utf8'), empresa, taxas))

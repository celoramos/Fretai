import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { type Empresa, lacunas, preencherSite, problemasDaEmpresa } from '../src/lacunas.ts'

const ler = (caminho: string) => readFileSync(new URL(caminho, import.meta.url), 'utf8')
const SITE = ler('../../site/index.html')
const APP = ler('../src/pages/Legal.tsx')
const EMPRESA = JSON.parse(ler('../src/empresa.json')) as Empresa

const VAZIA: Empresa = {
  razaoSocial: '', cnpj: '', endereco: '', email: '', encarregado: '', respostaEmDias: null, hospedagem: '', servicoDeEmail: '', prazosDeGuarda: [],
  responsabilidade: [], avisoDeMudanca: '', foro: '', revisadoPorAdvogado: false, privacidadeAtualizadaEm: '1 de janeiro de 2027', termosAtualizadosEm: '2 de janeiro de 2027',
}
const CHEIA: Empresa = {
  ...VAZIA, razaoSocial: 'Transportes & Cia Ltda', cnpj: '11.222.333/0001-81', endereco: 'Rua A, 10, Salvador/BA.', email: 'dados@exemplo.com.br', encarregado: 'Fulana de Tal',
  respostaEmDias: 15, hospedagem: 'Servidor Tal, em São Paulo', servicoDeEmail: 'Correio Tal', prazosDeGuarda: ['Conta: 5 anos.', 'Canhoto: 2 anos.'],
  responsabilidade: ['Primeiro parágrafo.', 'Segundo parágrafo.'], avisoDeMudanca: 'Quem já tem conta recebe um e-mail.', foro: 'Salvador/BA', revisadoPorAdvogado: true,
}
const SEM_DECISAO = { empresa: null, pessoaFisica: null }
const nomes = Object.keys(lacunas(VAZIA, SEM_DECISAO)) as (keyof ReturnType<typeof lacunas>)[]
const vezes = (texto: string, trecho: string) => texto.split(trecho).length - 1

describe('os dados que faltam na Privacidade e nos Termos', () => {
  it('vazio, o site e o app mostram as mesmas lacunas, nos mesmos lugares', () => {
    for (const nome of nomes) {
      const falta = lacunas(VAZIA, SEM_DECISAO)[nome].falta
      const noSite = vezes(SITE, `<p class="falta-dado" data-lacuna="${nome}"><strong>Falta preencher:</strong> ${falta} Esta página não está completa sem isso.</p>`)
      assert.ok(noSite > 0, `${nome}: falta no site ou diz outra coisa`)
      assert.equal(vezes(APP, `<Dado nome="${nome}" />`), noSite, `${nome}: o app e o site mostram em lugares diferentes`)
    }
    assert.equal(vezes(SITE, 'class="falta-dado"'), vezes(SITE, 'data-lacuna="'), 'lacuna sem nome no site')
    assert.equal(vezes(preencherSite(SITE, VAZIA, SEM_DECISAO), 'Falta preencher'), vezes(SITE, 'Falta preencher'))
  })

  it('preenchido, não sobra lacuna, rascunho nem pré-lançamento', () => {
    const site = preencherSite(SITE, CHEIA, { empresa: 3, pessoaFisica: 15 })
    for (const sobra of ['Falta preencher', 'falta-dado"', 'Rascunho escrito', 'Em pré-lançamento.', 'data-rodape']) assert.equal(vezes(site, sobra), 0, sobra)
    assert.equal(vezes(site, 'O Fretaí é operado por Transportes &#38; Cia Ltda, CNPJ 11.222.333/0001-81. Endereço: Rua A, 10, Salvador/BA.</p>'), 2)
    assert.match(site, /<footer[\s\S]*Transportes &#38; Cia Ltda, CNPJ 11\.222\.333\/0001-81[\s\S]*<\/footer>/)
    for (const dado of ['dados@exemplo.com.br', 'Fulana de Tal', 'em até 15 dias', 'Servidor Tal', 'Correio Tal', '<p>Canhoto: 2 anos.</p>', '<p>Segundo parágrafo.</p>', 'recebe um e-mail', 'Salvador/BA',
      'Atualizada em 1 de janeiro de 2027.', 'Atualizada em 2 de janeiro de 2027.']) assert.ok(site.includes(dado), dado)
  })

  it('um dado só não fecha a lacuna que pede dois', () => {
    assert.ok(lacunas({ ...VAZIA, razaoSocial: 'X' }, SEM_DECISAO).quem.falta)
    assert.ok(lacunas({ ...VAZIA, email: 'a@b.com' }, SEM_DECISAO).pedidos.falta)
  })

  it('o que a pessoa digita não vira marcação no site', () => {
    assert.ok(preencherSite(SITE, { ...CHEIA, avisoDeMudanca: '<script>alert(1)</script> $& fim' }, SEM_DECISAO).includes('&#60;script&#62;alert(1)&#60;/script&#62; $&#38; fim'))
  })
})

describe('a taxa nos Termos', () => {
  const texto = (empresa: number | null, pessoaFisica: number | null) => lacunas(VAZIA, { empresa, pessoaFisica }).taxa.texto?.join(' ')

  it('só aparece quando as duas foram decididas', () => {
    assert.equal(texto(null, null), undefined)
    assert.equal(texto(3, null), undefined)
    assert.equal(texto(null, 0), undefined)
  })

  it('diz quem paga, quanto e quando volta', () => {
    assert.match(texto(2.5, 15) ?? '', /2,5% em frete de empresa e 15% em frete de pessoa física/)
    assert.match(texto(2.5, 15) ?? '', /O motorista não paga taxa/)
    assert.match(texto(2.5, 15) ?? '', /cancelado antes da saída/)
  })

  it('zero é não cobrar, e uma só cobrada não inventa a outra', () => {
    assert.equal(texto(0, 0), 'O Fretaí não cobra taxa, nem de quem contrata nem do motorista.')
    assert.match(texto(0, 15) ?? '', /15% em frete de pessoa física\. Frete de empresa não tem taxa\./)
    assert.match(texto(3, 0) ?? '', /3% em frete de empresa\. Frete de pessoa física não tem taxa\./)
  })
})

describe('empresa.json', () => {
  it('o que está versionado não tem erro', () => assert.deepEqual(problemasDaEmpresa(EMPRESA), []))

  it('vazio ou certo passa; dado errado é apontado pelo nome do campo', () => {
    assert.deepEqual(problemasDaEmpresa(VAZIA), [])
    assert.deepEqual(problemasDaEmpresa(CHEIA), [])
    assert.deepEqual(problemasDaEmpresa({ ...CHEIA, cnpj: '12.ABC.345/01DE-35' }), [], 'CNPJ com letras, o formato novo da Receita')
    const erro = (e: Partial<Empresa>) => problemasDaEmpresa({ ...CHEIA, ...e }).join()
    assert.match(erro({ cnpj: '11.222.333/0001-82' }), /cnpj/)
    assert.match(erro({ email: 'sem arroba' }), /email/)
    assert.match(erro({ respostaEmDias: 30 }), /respostaEmDias/)
    assert.match(erro({ termosAtualizadosEm: '02/01/2027' }), /termosAtualizadosEm/)
    assert.match(erro({ privacidadeAtualizadaEm: '' }), /privacidadeAtualizadaEm/)
  })
})

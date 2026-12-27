/*
 * O que só quem opera o Fretaí sabe dizer na Privacidade e nos Termos: os dados de empresa.json e as taxas da
 * configuração. As frases saem daqui para o app (Legal.tsx) e para o site (deploy/textos-do-site.mjs), e por isso os
 * dois dizem o mesmo. Campo vazio continua na página como "Falta preencher": nada é inventado.
 */
import { contar, paraDigitar } from './formato.ts'
import type { TAXAS } from './taxa.ts'

export interface Empresa {
  razaoSocial: string
  cnpj: string
  endereco: string
  /** Contato e pedidos sobre dados pessoais. */
  email: string
  encarregado: string
  respostaEmDias: number | null
  hospedagem: string
  servicoDeEmail: string
  /** Um item por parágrafo, como em responsabilidade. */
  prazosDeGuarda: string[]
  responsabilidade: string[]
  avisoDeMudanca: string
  foro: string
  revisadoPorAdvogado: boolean
  privacidadeAtualizadaEm: string
  termosAtualizadosEm: string
}

type Dado = { texto: string[]; falta?: undefined } | { texto?: undefined; falta: string }

const semPonto = (t: string) => t.trim().replace(/\.$/, '')

/** O texto pronto, se tudo o que ele usa foi preenchido; senão, o que falta. */
function dado(usa: (string | number | null)[], texto: string, falta: string): Dado {
  return usa.every((v) => (typeof v === 'string' ? v.trim() : v)) ? { texto: [texto] } : { falta }
}

function paragrafos(textos: string[], falta: string): Dado {
  const cheios = textos.map((t) => t.trim()).filter(Boolean)
  return cheios.length ? { texto: cheios } : { falta }
}

const identificacao = (e: Empresa) => `${semPonto(e.razaoSocial)}, CNPJ ${e.cnpj.trim()}`

export function lacunas(e: Empresa, taxas: typeof TAXAS) {
  return {
    quem: dado([e.razaoSocial, e.cnpj, e.endereco], `O Fretaí é operado por ${identificacao(e)}. Endereço: ${semPonto(e.endereco)}.`,
      'o nome da empresa que opera o Fretaí (razão social), o CNPJ e o endereço.'),
    contato: dado([e.email, e.encarregado], `E-mail para pedidos sobre seus dados: ${e.email}. Encarregado (DPO): ${semPonto(e.encarregado)}.`,
      'o e-mail para pedidos sobre seus dados e o nome do encarregado (DPO).'),
    hospedagem: dado([e.hospedagem, e.servicoDeEmail], `O sistema e os arquivos ficam em: ${semPonto(e.hospedagem)}. Os e-mails saem por: ${semPonto(e.servicoDeEmail)}.`,
      'onde o sistema fica hospedado, qual empresa guarda os arquivos e qual manda os e-mails.'),
    guarda: paragrafos(e.prazosDeGuarda,
      'por quanto tempo a conta, os fretes, os pagamentos, os documentos e as fotos do canhoto ficam guardados depois que o frete acaba ou a conta é fechada.'),
    pedidos: dado([e.email, e.respostaEmDias], `Mande o pedido para ${e.email}. A resposta chega em até ${contar(e.respostaEmDias ?? 0, 'dia', 'dias')}.`,
      'o canal para fazer esses pedidos e em quantos dias a resposta chega.'),
    taxa: textoDaTaxa(taxas),
    responsabilidade: paragrafos(e.responsabilidade,
      'até onde vai a responsabilidade do Fretaí por carga, atraso e dano. Esta parte precisa ser escrita por um advogado.'),
    mudanca: dado([e.avisoDeMudanca], e.avisoDeMudanca.trim(), 'como quem já tem conta fica sabendo de uma mudança.'),
    foro: dado([e.foro], `O foro é o de ${semPonto(e.foro)}.`, 'a cidade do foro.'),
  }
}

/** O que o código faz com a taxa: PreparacaoFrete (quando é fixada) e Pagamento (quem paga e quando volta). */
function textoDaTaxa({ empresa, pessoaFisica }: typeof TAXAS): Dado {
  if (empresa == null || pessoaFisica == null) return { falta: 'se o Fretaí cobra alguma taxa, de quem e quanto.' }
  if (empresa === 0 && pessoaFisica === 0) return { texto: ['O Fretaí não cobra taxa, nem de quem contrata nem do motorista.'] }
  const cobradas = [[empresa, 'frete de empresa'], [pessoaFisica, 'frete de pessoa física']] as const
  const quanto = cobradas.filter(([v]) => v > 0).map(([v, frete]) => `${paraDigitar(v)}% em ${frete}`).join(' e ')
  const isento = empresa === 0 ? ' Frete de empresa não tem taxa.' : pessoaFisica === 0 ? ' Frete de pessoa física não tem taxa.' : ''
  return {
    texto: [
      `Quem contrata paga uma taxa ao Fretaí, somada ao valor do frete no mesmo Pix: ${quanto}.${isento} O motorista não paga taxa e recebe o valor combinado inteiro.`,
      'Vale a taxa do dia em que o frete foi publicado ou editado, e ela aparece antes de pagar. Se o frete é cancelado antes da saída, ou se o valor dele volta inteiro, a taxa volta junto. Se só uma parte volta, a taxa não volta. A estadia não tem taxa.',
    ],
  }
}

/** CNPJ só com números ou no formato novo, com letras: a conta é a mesma da API (EmpresaGateway). */
function cnpjConfere(cnpj: string) {
  const c = cnpj.replace(/[.\-/\s]/g, '').toUpperCase()
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c)) return false
  const digito = (tamanho: number) => {
    const soma = [...c.slice(0, tamanho)].reduce((t, x, i) => t + (x.charCodeAt(0) - 48) * (((tamanho - 1 - i) % 8) + 2), 0)
    return soma % 11 < 2 ? 0 : 11 - (soma % 11)
  }
  return digito(12) === Number(c[12]) && digito(13) === Number(c[13])
}

const DATA = /^\d{1,2} de (janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro) de 20\d{2}$/

/** O que está errado em empresa.json, pelo nome do campo. Vazio não é erro, a não ser nas datas. */
export function problemasDaEmpresa(e: Empresa) {
  const problemas: string[] = []
  if (e.cnpj && !cnpjConfere(e.cnpj)) problemas.push(`cnpj: ${e.cnpj} não é um CNPJ válido`)
  if (e.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email)) problemas.push(`email: ${e.email} não é um e-mail`)
  // A LGPD (art. 19, II) dá até 15 dias para a declaração completa.
  if (e.respostaEmDias != null && !(e.respostaEmDias >= 1 && e.respostaEmDias <= 15)) problemas.push('respostaEmDias: a LGPD dá até 15 dias')
  for (const campo of ['privacidadeAtualizadaEm', 'termosAtualizadosEm'] as const) {
    if (!DATA.test(e[campo])) problemas.push(`${campo}: escreva como "2 de janeiro de 2027"`)
  }
  return problemas
}

const escapar = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

/** O index.html do site, publicado: com o que já foi preenchido, a identificação da empresa no rodapé e sem o aviso de
 *  pré-lançamento. Para tudo se o site mudou e uma das marcas sumiu. */
export function preencherSite(html: string, empresa: Empresa, taxas: typeof TAXAS) {
  let site = html
  /** novo: null deixa como está. */
  const troca = (marca: RegExp, novo: string | null, oQue: string) => {
    if (!site.match(marca)) throw new Error(`Não achei no site ${oQue}. O index.html mudou?`)
    if (novo != null) site = site.replace(marca, () => novo)
  }
  const dados = lacunas(empresa, taxas)
  for (const [nome, { texto }] of Object.entries(dados)) {
    troca(new RegExp(`<p class="falta-dado" data-lacuna="${nome}">.*?</p>`, 'g'), texto ? texto.map((t) => `<p>${escapar(t)}</p>`).join('\n    ') : null, `a lacuna ${nome}`)
  }
  troca(/<p class="data" data-atualizada="privacidade">.*?<\/p>/g, `<p class="data">Atualizada em ${empresa.privacidadeAtualizadaEm}.</p>`, 'a data da Privacidade')
  troca(/<p class="data" data-atualizada="termos">.*?<\/p>/g, `<p class="data">Atualizada em ${empresa.termosAtualizadosEm}.</p>`, 'a data dos Termos')
  troca(/<p data-rascunho>.*?<\/p>\s*/g, empresa.revisadoPorAdvogado ? '' : null, 'o aviso de rascunho')
  const rodape = [identificacao(empresa), semPonto(empresa.endereco), empresa.email].filter(Boolean).join('. ')
  troca(/<p class="nota" data-rodape>.*?<\/p>/g, dados.quem.texto ? `<p class="nota">${escapar(rodape)}</p>` : '', 'o rodapé')
  return site
}

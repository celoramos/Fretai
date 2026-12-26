/** Comprovante de renda do motorista: emitir (logado) e conferir pelo código (público). */
import type { ComprovanteRenda, VerificacaoComprovante } from '../../tipos'
import { motoristaDemo } from '../cadastros'
import { invalido, json, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { M1, cobrancasEstadia, fretes, pagamentos } from '../semente'

const FUSO = 'America/Sao_Paulo'
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
/**
 * Os comprovantes emitidos na demonstração, para a página de conferência achar pelo código. Ficam na sessão
 * do navegador: abrir a conferência pelo link recarrega a página, e a memória do módulo some.
 */
const CHAVE = 'fretai.demo.comprovantes'
const emitidos = {
  get: (codigo: string): VerificacaoComprovante | undefined => (JSON.parse(sessionStorage.getItem(CHAVE) ?? '{}') as Record<string, VerificacaoComprovante>)[codigo],
  set: (codigo: string, v: VerificacaoComprovante) => {
    sessionStorage.setItem(CHAVE, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(CHAVE) ?? '{}'), [codigo]: v }))
  },
}

const mesDe = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit' }).format(new Date(iso))
const diaDe = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date(iso))
const sortear = () => Array.from({ length: 12 }, () => ALFABETO[Math.floor(Math.random() * ALFABETO.length)]).join('')
const impresso = (c: string) => `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`
const cpfDemo = '52998224725'

function mesesEntre(de: string, ate: string) {
  const lista: string[] = []
  for (let [a, m] = de.split('-').map(Number); `${a}-${String(m).padStart(2, '0')}` <= ate; m === 12 ? (a++, m = 1) : m++) {
    lista.push(`${a}-${String(m).padStart(2, '0')}`)
  }
  return lista
}

/** As parcelas que caíram na chave Pix do motorista no período, como na API (ComprovanteRendaService). */
function linhas(meses: string[]) {
  const dentro = (iso: string | null): iso is string => iso != null && meses.includes(mesDe(iso))
  return pagamentos.flatMap((p) => {
    const f = fretes.find((x) => x.id === p.freteId)
    if (!f || f.motorista?.id !== M1) return []
    const rota = `${f.coleta.cidade} → ${f.entrega.cidade}`
    const l: ComprovanteRenda['linhas'] = []
    if (p.valorAdiantamento > 0 && dentro(p.adiantamentoLiberadoEm)) l.push({ data: diaDe(p.adiantamentoLiberadoEm), freteId: f.id, rota, parcela: 'Adiantamento', valor: p.valorAdiantamento })
    if (dentro(p.saldoLiberadoEm)) l.push({ data: diaDe(p.saldoLiberadoEm), freteId: f.id, rota, parcela: 'Saldo', valor: p.valorSaldo })
    const e = cobrancasEstadia.find((x) => x.freteId === f.id)
    if (e && dentro(e.repassadoEm)) l.push({ data: diaDe(e.repassadoEm), freteId: f.id, rota, parcela: 'Estadia', valor: e.valor })
    return l
  }).sort((a, z) => a.data.localeCompare(z.data))
}

const soma = (l: ComprovanteRenda['linhas']) => Math.round(l.reduce((t, x) => t + x.valor, 0) * 100) / 100
const fretesDe = (l: ComprovanteRenda['linhas']) => new Set(l.map((x) => x.freteId)).size

function emitir({ b }: Autenticado) {
  const de = String(b.de ?? '')
  const ate = String(b.ate ?? '')
  if (!/^\d{4}-\d{2}$/.test(de) || !/^\d{4}-\d{2}$/.test(ate)) return invalido({ de: 'Informe o mês de início (AAAA-MM).' })
  if (de > ate) return problema(400, 'Não entendemos o pedido', 'O mês de início vem antes do mês final.')
  if (ate > mesDe(new Date().toISOString())) return problema(400, 'Não entendemos o pedido', 'O comprovante vai até o mês atual: renda futura não se comprova.')
  const meses = mesesEntre(de, ate)
  if (meses.length > 12) return problema(400, 'Não entendemos o pedido', 'O comprovante cobre até 12 meses.')
  const l = linhas(meses)
  const total = soma(l)
  const fim = new Date(Number(ate.slice(0, 4)), Number(ate.slice(5)), 0).getDate()
  const comprovante: ComprovanteRenda = {
    codigo: impresso(sortear()), nome: motoristaDemo.nome, cpf: cpfDemo.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'),
    periodoInicio: `${de}-01`, periodoFim: `${ate}-${fim}`, total, mediaMensal: Math.round((total / meses.length) * 100) / 100,
    fretes: fretesDe(l), linhas: l, emitidoEm: new Date().toISOString(),
    meses: meses.map((mes) => {
      const doMes = l.filter((x) => x.data.startsWith(mes))
      return { mes, total: soma(doMes), fretes: fretesDe(doMes) }
    }),
  }
  emitidos.set(comprovante.codigo.replace(/-/g, ''), {
    codigo: comprovante.codigo, nome: comprovante.nome, cpfMascarado: `***.${cpfDemo.slice(3, 6)}.${cpfDemo.slice(6, 9)}-**`,
    periodoInicio: comprovante.periodoInicio, periodoFim: comprovante.periodoFim, total, fretes: comprovante.fretes, emitidoEm: comprovante.emitidoEm,
  })
  return json(comprovante, 201)
}

export const rotasDeRenda: Rota<Autenticado>[] = [
  {
    metodo: 'POST', caminho: /^\/api\/motoristas\/([^/]+)\/comprovantes-renda$/,
    responder: (c, m) => (c.token === 'demo-motorista' && m[1] === M1 ? emitir(c) : problema(403, 'Você não tem acesso a isso', 'Só o próprio motorista emite o comprovante de renda.')),
  },
]

export const rotaDeConferencia: Rota = {
  metodo: 'GET', caminho: /^\/api\/comprovantes-renda\/([^/]+)$/,
  responder: (_c, m) => {
    const achado = emitidos.get(decodeURIComponent(m[1]).replace(/[^0-9A-Za-z]/g, '').toUpperCase())
    return achado ? json(achado) : problema(404, 'Não encontrado', 'Nenhum comprovante com este código. Confira as 12 letras e números do papel.')
  },
}

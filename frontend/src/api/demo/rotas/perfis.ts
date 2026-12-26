/** Perfis e cadastros: calculadora, motorista, cliente, veículos, empresa e conferência facial. */
import type { Documento, Empresa, SituacaoIdentidade, Veiculo } from '../../tipos'
import { documentos, semRecusa, semUrl, semValidade, DOC_EXEMPLO, PLACA, TELEFONE, clienteDemo, dadosDoVeiculo, dadosEmpresa, identidadeDe, identidades, motoristaDemo, pendentesRosto } from '../cadastros'
import { soAdmin } from '../contas'
import { telefones } from '../entrega'
import { calcular } from '../regras'
import { invalido, json, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { M1, U_CLIENTE, clientes, empresas, iso, perfisEmpresa, perfisMotorista, veiculos } from '../semente'

const CATEGORIAS = ['TAC', 'ETC', 'CTC']
const ENQUADRAMENTOS = ['AUTONOMO_PF', 'MEI_CAMINHONEIRO', 'EMPRESA']

function definirRegulatorio({ b }: Autenticado) {
  const erros: Record<string, string> = {}
  if (!CATEGORIAS.includes(String(b.categoriaAntt))) erros.categoriaAntt = 'Informe a categoria do RNTRC: TAC, ETC ou CTC.'
  if (!ENQUADRAMENTOS.includes(String(b.enquadramentoFiscal))) erros.enquadramentoFiscal = 'Informe como você recebe: autônomo, MEI Caminhoneiro ou empresa.'
  if (Object.keys(erros).length) return invalido(erros)
  Object.assign(motoristaDemo, { categoriaAntt: b.categoriaAntt, enquadramentoFiscal: b.enquadramentoFiscal })
  return json(motoristaDemo)
}

/** O mesmo checklist da API (HabilitacaoAntt), montado com o cofre e o cadastro da demonstração. */
function habilitacaoDe(id: string) {
  const hoje = new Date().toISOString().slice(0, 10)
  const emDia = new Set(documentos.filter((d) => d.motoristaId === id && d.verificado && !(d.validoAte && d.validoAte < hoje)).map((d) => d.tipo))
  const doc = (codigo: string, rotulo: string) => ({ codigo, rotulo, atendido: emDia.has(codigo as Documento['tipo']) })
  const eu = id === M1 ? motoristaDemo : null
  const requisitos = [
    doc('CNH', 'CNH em dia'), doc('CRLV', 'CRLV em dia'), doc('RNTRC', 'RNTRC ativo'),
    doc('APOLICE_RCTRC', 'Seguro RCTR-C vigente'), doc('APOLICE_RCDC', 'Seguro RC-DC vigente'), doc('APOLICE_RCV', 'Seguro RC-V vigente'),
    { codigo: 'CATEGORIA_ANTT', rotulo: 'Categoria no RNTRC (TAC, ETC ou CTC)', atendido: eu?.categoriaAntt != null },
    { codigo: 'ENQUADRAMENTO_FISCAL', rotulo: 'Como você recebe (autônomo, MEI ou empresa)', atendido: eu?.enquadramentoFiscal != null },
    { codigo: 'CHAVE_PIX', rotulo: 'Chave Pix para receber', atendido: eu?.temChavePix ?? false },
    { codigo: 'ROSTO', rotulo: 'Rosto conferido', atendido: identidadeDe(id).status === 'APROVADA' },
  ]
  return { habilitado: requisitos.every((r) => r.atendido), requisitos }
}

function atualizarMotorista({ b }: Autenticado) {
  const erros: Record<string, string> = {}
  const nome = String(b.nome ?? '').trim()
  if (nome.length < 2) erros.nome = 'O nome deve ter entre 2 e 100 caracteres.'
  if (!TELEFONE.test(String(b.telefone ?? ''))) erros.telefone = 'Telefone inválido. Use DDD + número.'
  if (Object.keys(erros).length) return invalido(erros)
  // Como na API: o telefone fica só com dígitos, e é o número que quem contratou recebe depois do aceite.
  const digitos = String(b.telefone).replace(/\D/g, '')
  Object.assign(motoristaDemo, { nome, telefone: digitos })
  telefones[M1] = digitos
  perfisMotorista[M1].nome = nome
  return json(motoristaDemo)
}

function trocarChavePix({ b }: Autenticado) {
  if (!String(b.chavePix ?? '').trim()) return invalido({ chavePix: 'Informe a chave Pix.' })
  // Como na API: trocar a chave pede a senha atual (ou, na conta só com Google, a credencial do Google).
  const confirmou = motoristaDemo.temSenha ? b.senhaAtual === 'demo123' : b.credencialGoogle === 'demo-google'
  if (!confirmou) return problema(422, 'Não deu para continuar', motoristaDemo.temSenha ? 'A senha não confere.' : 'Confirme com a mesma conta Google que você usa para entrar.')
  motoristaDemo.temChavePix = true
  return json(motoristaDemo)
}

function definirBase({ b }: Autenticado) {
  const raio = Number(b.raioKm)
  if (!(raio >= 1 && raio <= 1000)) return invalido({ raioKm: 'O raio vai de 1 a 1000 km.' })
  if (b.cep != null && !/^\d{5}-?\d{3}$/.test(String(b.cep))) return invalido({ cep: 'Digite os 8 números do CEP.' })
  if (b.cep == null && (b.latitude == null || b.longitude == null)) return invalido({ origemInformada: 'Informe o CEP ou use a sua localização.' })
  Object.assign(motoristaDemo, { baseCep: b.cep == null ? null : String(b.cep), raioInteresseKm: raio })
  return json(motoristaDemo)
}

function definirPreferencias({ b }: Autenticado) {
  motoristaDemo.aceitaFeriado = Boolean(b.aceitaFeriado)
  return json(motoristaDemo)
}

function atualizarEmpresa(e: Empresa, { b }: Autenticado) {
  const fone = String(b.telefone ?? '').trim()
  const nomeFantasia = String(b.nomeFantasia ?? '').trim() || null
  if (!fone) return invalido({ telefone: 'O telefone é obrigatório.' })
  if (!TELEFONE.test(fone)) return invalido({ telefone: 'Telefone inválido. Use DDD + número.' })
  Object.assign(e, { nomeFantasia, telefone: fone.replace(/\D/g, '') })
  // O nome novo aparece nos fretes e no perfil público, como na API.
  Object.assign(empresas[e.id as keyof typeof empresas] as { nomeFantasia: string | null }, { nomeFantasia })
  Object.assign(perfisEmpresa[e.id], { nomeFantasia })
  return json(e)
}

function enviarIdentidade(id: string) {
  const atual = identidadeDe(id)
  if (atual.status === 'APROVADA') return problema(409, 'Já conferido', 'Seu rosto já foi conferido.')
  if (atual.status === 'EM_REVISAO') return problema(409, 'Em revisão', 'Seu cadastro facial já está em revisão. Espere a resposta.')
  const enviada: SituacaoIdentidade = { status: 'EM_REVISAO', motivoRecusa: null, enviadaEm: iso(0), decididaEm: null }
  identidades[id] = enviada
  // Na demonstração não há administrador de plantão: a resposta sai sozinha em alguns segundos.
  setTimeout(() => { identidades[id] = { ...enviada, status: 'APROVADA', decididaEm: iso(0) } }, 8000)
  return json(enviada, 201)
}

/** As escritas no cadastro do motorista da demonstração, por método e subcaminho. */
const DO_MOTORISTA: Record<string, (c: Autenticado) => Response> = {
  'PUT ': (c) => atualizarMotorista(c),
  'PUT /chave-pix': (c) => trocarChavePix(c),
  'PUT /base': (c) => definirBase(c),
  'PATCH /preferencias': (c) => definirPreferencias(c),
  'PUT /regulatorio': (c) => definirRegulatorio(c),
}

export const rotasDePerfis: Rota<Autenticado>[] = [
  {
    metodo: 'POST', caminho: '/api/calculadora/frete',
    responder: ({ b }) => {
      const { erros, resultado } = calcular(b)
      return erros ? invalido(erros) : json(resultado)
    },
  },
  {
    caminho: /^\/api\/motoristas\/([^/]+)(\/chave-pix|\/base|\/preferencias|\/regulatorio)?$/,
    quando: (_c, m) => m[1] === M1,
    responder: (c, m) => {
      if (c.metodo === 'GET' && !m[2]) return json(motoristaDemo)
      const acao = DO_MOTORISTA[`${c.metodo} ${m[2] ?? ''}`]
      return acao ? acao(c) : null
    },
  },
  {
    caminho: /^\/api\/clientes\/([^/]+)$/, quando: ({ metodo }) => metodo === 'GET' || metodo === 'PUT',
    responder: ({ metodo, b, token }, m) => {
      if (token !== 'demo-cliente' || m[1] !== U_CLIENTE) return problema(403, 'Você não tem acesso a isso', 'Seu usuário não tem permissão para este recurso.')
      if (metodo === 'GET') return json(clienteDemo)
      const erros: Record<string, string> = {}
      const nome = String(b.nome ?? '').trim()
      if (!nome) erros.nome = 'O nome é obrigatório.'
      else if (nome.length < 2 || nome.length > 100) erros.nome = 'O nome deve ter entre 2 e 100 caracteres.'
      if (!String(b.telefone ?? '').trim()) erros.telefone = 'O telefone é obrigatório.'
      else if (!TELEFONE.test(String(b.telefone))) erros.telefone = 'Telefone inválido. Use DDD + número.'
      if (Object.keys(erros).length) return invalido(erros)
      const digitos = String(b.telefone).replace(/\D/g, '')
      Object.assign(clienteDemo, { nome, telefone: digitos })
      // Como na API: o nome novo aparece nos fretes, e o motorista de um frete fechado passa a receber o celular novo.
      clientes[U_CLIENTE].nome = nome
      telefones[U_CLIENTE] = digitos
      return json(clienteDemo)
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/motoristas\/([^/]+)\/veiculos$/,
    responder: ({ b }, m) => {
      const placa = String(b.placa ?? '').toUpperCase().replace('-', '')
      const erros: Record<string, string> = {}
      if (!PLACA.test(placa)) erros.placa = 'Placa inválida. Use o formato ABC1234 ou ABC1D23.'
      else if (veiculos.some((v) => v.placa === placa)) erros.placa = 'Já existe um veículo com essa placa.'
      const dados = dadosDoVeiculo(b, erros)
      if (Object.keys(erros).length) return invalido(erros)
      const novo: Veiculo = { id: `v${veiculos.length + 1}`, motoristaId: m[1], placa, ...dados, criadoEm: iso(0) }
      veiculos.push(novo)
      return json(novo, 201)
    },
  },
  {
    metodo: 'PUT', caminho: /^\/api\/motoristas\/([^/]+)\/veiculos\/([^/]+)$/,
    responder: ({ b }, m) => {
      const v = veiculos.find((x) => x.id === m[2] && x.motoristaId === m[1])
      if (!v) return problema(404, 'Veículo não encontrado', 'Esse veículo não existe.')
      const erros: Record<string, string> = {}
      const dados = dadosDoVeiculo(b, erros)
      if (Object.keys(erros).length) return invalido(erros)
      Object.assign(v, dados)
      return json(v)
    },
  },
  {
    metodo: 'DELETE', caminho: /^\/api\/motoristas\/([^/]+)\/veiculos\/([^/]+)$/,
    responder: (_c, m) => {
      const i = veiculos.findIndex((v) => v.id === m[2] && v.motoristaId === m[1])
      if (i < 0) return problema(404, 'Veículo não encontrado', 'Esse caminhão não existe.')
      veiculos.splice(i, 1)
      return new Response(null, { status: 204 })
    },
  },
  {
    caminho: /^\/api\/empresas\/([0-9a-f-]{36})$/,
    responder: (c, m) => {
      const e = dadosEmpresa[m[1]]
      if (!e) return problema(404, 'Não encontramos isso', 'Empresa não encontrada.')
      if (c.metodo === 'GET') return json(e)
      if (c.metodo === 'PUT') return atualizarEmpresa(e, c)
      return null
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/empresas\/([^/]+)\/analise$/,
    responder: (_c, m) => {
      const e = dadosEmpresa[m[1]]
      if (e?.situacao !== 'RECUSADA') return problema(409, 'Não dá para fazer isso agora', 'Só um cadastro recusado pede outra análise.')
      return json(Object.assign(e, { situacao: 'EM_ANALISE', motivoRecusa: null }))
    },
  },
  {
    metodo: 'GET', caminho: /^\/api\/empresas\/([^/]+)\/perfil$/,
    responder: (_c, m) => json(perfisEmpresa[m[1]]),
  },
  {
    metodo: 'GET', caminho: /^\/api\/motoristas\/([^/]+)\/perfil$/,
    responder: (_c, m) => {
      const id = m[1]
      const rosto = identidadeDe(id)
      return json({ ...perfisMotorista[id], rostoConferido: rosto.status === 'APROVADA',
        rostoConferidoEm: rosto.status === 'APROVADA' ? (rosto.decididaEm ?? rosto.enviadaEm) : null })
    },
  },
  {
    caminho: /^\/api\/motoristas\/([^/]+)\/identidade$/,
    responder: ({ metodo }, m) => {
      const id = m[1]
      if (metodo === 'GET') return json(identidadeDe(id))
      if (metodo === 'POST') return enviarIdentidade(id)
      return null
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/motoristas\/([^/]+)\/identidade\/cnh\/link$/,
    responder: (_c) => {
      return json({ url: DOC_EXEMPLO('CNH'), expiraEm: iso(0.007) })
    },
  },
  {
    metodo: 'GET', caminho: '/api/identidades/pendentes',
    responder: ({ token }) => soAdmin(token) ?? json(pendentesRosto),
  },
  {
    metodo: 'POST', caminho: /^\/api\/identidades\/([^/]+)\/(aprovacao|recusa|selfie\/link)$/,
    responder: ({ b, token }, m) => {
      const negado = soAdmin(token)
      if (negado) return negado
      const item = pendentesRosto.find((x) => x.id === m[1])
      if (!item) return problema(404, 'Cadastro facial não encontrado', 'Esse cadastro facial não está mais na fila.')
      if (m[2] === 'selfie/link') return json({ url: DOC_EXEMPLO('Selfie'), expiraEm: iso(0.007) })
      const motivo = String(b.motivo ?? '').trim()
      if (m[2] === 'recusa' && !motivo) {
        return json({ title: 'Confira os campos', detail: 'Diga ao motorista por que o rosto foi recusado.', status: 400,
          erros: { motivo: 'Diga ao motorista por que o rosto foi recusado.' } }, 400)
      }
      pendentesRosto.splice(pendentesRosto.indexOf(item), 1)
      identidades[item.motoristaId] = { status: m[2] === 'aprovacao' ? 'APROVADA' : 'RECUSADA',
        motivoRecusa: m[2] === 'recusa' ? motivo : null, enviadaEm: item.enviadaEm, decididaEm: iso(0) }
      return json(identidades[item.motoristaId])
    },
  },
  {
    metodo: 'GET', caminho: /^\/api\/motoristas\/([^/]+)\/habilitacao$/,
    responder: (_c, m) => (perfisMotorista[m[1]] ? json(habilitacaoDe(m[1])) : problema(404, 'Não encontrado', 'Motorista não encontrado.')),
  },
  {
    metodo: 'GET', caminho: /^\/api\/motoristas\/([^/]+)\/documentos$/,
    responder: ({ token }, m) => {
      if (token !== 'demo-admin' && !(token === 'demo-motorista' && m[1] === M1)) return problema(403, 'Você não tem acesso a isso', 'Só o motorista e o administrador veem o cofre de documentos.')
      return json(documentos.filter((d) => d.motoristaId === m[1] && d.freteId == null).sort((a, z) => z.criadoEm.localeCompare(a.criadoEm)).map(semUrl))
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/motoristas\/([^/]+)\/documentos$/,
    responder: ({ corpo, token }, m) => {
      if (token !== 'demo-motorista' || m[1] !== M1) return problema(403, 'Você não tem acesso a isso', 'Cada motorista envia só para o próprio cofre.')
      const dados = corpo as FormData
      const arquivo = dados.get('arquivo')
      if (!(arquivo instanceof Blob)) return problema(400, 'Sem arquivo', 'Envie PDF, PNG ou JPEG.')
      if (arquivo.size > 10 * 1024 * 1024) return problema(422, 'Arquivo grande', 'O arquivo deve ter até 10 MB.')
      const novo = {
        id: `d${documentos.length + 1}`, motoristaId: M1, freteId: null, tipo: String(dados.get('tipo')) as Documento['tipo'],
        contentType: arquivo.type, tamanhoBytes: arquivo.size, verificado: false, verificadoEm: null, ...semRecusa, ...semValidade,
        criadoEm: iso(0), url: URL.createObjectURL(arquivo),
      }
      documentos.push(novo)
      return json(semUrl(novo), 201)
    },
  },
  {
    metodo: 'GET', caminho: /^\/api\/motoristas\/([^/]+)\/veiculos$/,
    responder: (_c, m) => json(veiculos.filter((v) => v.motoristaId === m[1])),
  },
]

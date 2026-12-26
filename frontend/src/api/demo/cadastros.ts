/** Cadastros da demonstração: motorista, cliente, veículos, conferência facial, documentos e empresa. */
import type { AcessoDocumento, Cliente, Documento, Empresa, EmpresaPendente, Frete, IdentidadePendente, Motorista, SituacaoIdentidade, StatusFrete, Veiculo } from '../tipos'
import { telefones } from './entrega.ts'
import { E1, M1, M2, M3, U_CLIENTE, U_EMPRESA, clientes, empresas, fretes, iso } from './semente.ts'

// ---------- perfil do motorista ----------

export const motoristaDemo: Motorista = {
  id: M1, nome: 'João Batista Ferreira', email: 'motorista@demo.fretai', telefone: telefones[M1], tipoVeiculo: 'CAMINHAO',
  placa: 'ABC1D23', aceitaFeriado: true, temChavePix: true, temSenha: true, criadoEm: '2025-06-01T12:00:00Z',
  categoriaAntt: 'TAC', enquadramentoFiscal: 'AUTONOMO_PF', baseCep: '13069-380', raioInteresseKm: 25,
}
/** O cadastro do cliente de exemplo, que a tela "Meus dados" lê e corrige. O telefone vem só com dígitos, como na API. */
export const clienteDemo: Cliente = {
  id: U_CLIENTE, nome: clientes[U_CLIENTE].nome, email: 'cliente@demo.fretai', telefone: telefones[U_CLIENTE], criadoEm: '2026-04-12T12:00:00Z',
}
export const TELEFONE = /^(\+?55)?\s?\(?\d{2}\)?\s?9?\d{4}-?\d{4}$/
export const PLACA = /^[A-Za-z]{3}-?\d[A-Za-z0-9]\d{2}$/
const rntrcDe = (b: Record<string, unknown>) => (b.rntrc == null || String(b.rntrc).trim() === '' ? null : String(b.rntrc))
const eixosDe = (b: Record<string, unknown>) => (b.numeroEixos == null || b.numeroEixos === '' ? null : Number(b.numeroEixos))

/** Os erros na ordem em que a API os devolve: categoria, modelo, RNTRC e eixos. */
function conferirVeiculo(v: { categoria: string; modelo: string; rntrc: string | null; eixos: number | null }, erros: Record<string, string>) {
  if (!['UTILITARIO', 'VAN', 'CAMINHAO'].includes(v.categoria)) erros.categoria = 'Escolha o tipo do veículo.'
  if (v.modelo.length > 60) erros.modelo = 'O modelo deve ter até 60 caracteres.'
  if (v.rntrc != null && !/^\d{8,9}$/.test(v.rntrc)) erros.rntrc = 'RNTRC inválido. Deve ter 8 ou 9 dígitos.'
  if (v.eixos != null && !(v.eixos >= 2 && v.eixos <= 9)) erros.numeroEixos = 'O veículo deve ter de 2 a 9 eixos.'
}

/** As regras de VeiculoRequest: tipo obrigatório, modelo até 60, dados de caminhão conferidos só quando vêm. */
export function dadosDoVeiculo(b: Record<string, unknown>, erros: Record<string, string>) {
  const categoria = String(b.categoria ?? '')
  const modelo = String(b.modelo ?? '').trim()
  const rntrc = rntrcDe(b)
  const eixos = eixosDe(b)
  conferirVeiculo({ categoria, modelo, rntrc, eixos }, erros)
  return {
    categoria: categoria as Veiculo['categoria'], modelo: modelo || null, rntrc, tipo: (b.tipo as string | null) || null,
    carroceria: (b.carroceria as string | null) || null, numeroEixos: eixos, rastreador: Boolean(b.rastreador),
  }
}

// ---------- conferência facial ----------

/** O motorista da demonstração (M1) começa sem cadastro facial: a primeira proposta leva ao Perfil. */
export const identidades: Record<string, SituacaoIdentidade> = {
  [M2]: { status: 'APROVADA', motivoRecusa: null, enviadaEm: '2026-02-15T12:00:00Z', decididaEm: null },
  [M3]: { status: 'EM_REVISAO', motivoRecusa: null, enviadaEm: iso(-0.4), decididaEm: null },
}
export const SEM_IDENTIDADE: SituacaoIdentidade = { status: 'NENHUMA', motivoRecusa: null, enviadaEm: null, decididaEm: null }
export const identidadeDe = (id: string) => identidades[id] ?? SEM_IDENTIDADE
export const rostoConferido = (id: string) => identidadeDe(id).status === 'APROVADA'
export const pendentesRosto: IdentidadePendente[] = [
  { id: 'id2', motoristaId: 'a1000000-0000-0000-0000-000000000004', nomeMotorista: 'Paulo Sérgio Andrade', cpfMascarado: '***.713.204-**', rostoBateu: true, similaridade: 0.78, confiancaVida: 0.97, enviadaEm: iso(-0.9) },
  { id: 'id1', motoristaId: M3, nomeMotorista: 'Ana Paula Siqueira', cpfMascarado: '***.482.915-**', rostoBateu: false, similaridade: 0.31, confiancaVida: 0.93, enviadaEm: iso(-0.4) },
]
/** Selfies da saída por frete. Em f13 uma já não bateu, para a cliente ver o botão de liberar. */
export const saidas: Record<string, { tentativas: number; conferida: boolean; falhou: boolean }> = {
  f13: { tentativas: 1, conferida: false, falhou: true },
}
export const TENTATIVAS_SAIDA = 3
export const saidaDe = (id: string) => (saidas[id] ??= { tentativas: 0, conferida: false, falhou: false })

// ---------- documentos ----------

// Platform fact: aba nova não navega para endereço data:, então o exemplo vira blob:, como o arquivo enviado.
// O arquivo de exemplo é SVG, mas os metadados dizem PNG: a API só aceita PDF, PNG e JPEG.
export const DOC_EXEMPLO = (titulo: string) => URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#F2F0EA"/><rect x="20" y="20" width="360" height="260" fill="none" stroke="#5B6270" stroke-width="3"/><text x="200" y="150" font-family="sans-serif" font-size="26" text-anchor="middle" fill="#1C1F24">${titulo} (exemplo)</text></svg>`], { type: 'image/svg+xml' }))
/** Os sete primeiros nasceram sem recusa; d8 foi recusado, para o motorista ver como a recusa chega. */
export const semRecusa = { recusadoEm: null, motivoRecusa: null }
/** Data daqui a N dias, como a API manda a validade (AAAA-MM-DD). */
export const dataDaqui = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
/** Verificado e longe de vencer; ou ainda sem validade conferida. */
const emDia = { validoAte: dataDaqui(900), vencido: false }
export const semValidade = { validoAte: null, vencido: false }
export const documentos: (Documento & { url: string })[] = [
  { id: 'd1', motoristaId: M1, freteId: 'f1', tipo: 'CNH', contentType: 'image/png', tamanhoBytes: 48_000, verificado: true, verificadoEm: iso(-200), ...semRecusa, ...emDia, criadoEm: iso(-0.5), url: DOC_EXEMPLO('CNH') },
  { id: 'd2', motoristaId: M1, freteId: 'f1', tipo: 'CRLV', contentType: 'image/png', tamanhoBytes: 52_000, verificado: true, verificadoEm: iso(-200), ...semRecusa, ...emDia, criadoEm: iso(-0.5), url: DOC_EXEMPLO('CRLV') },
  { id: 'd3', motoristaId: M2, freteId: 'f1', tipo: 'CNH', contentType: 'image/png', tamanhoBytes: 45_000, verificado: true, verificadoEm: iso(-90), ...semRecusa, ...emDia, criadoEm: iso(-0.3), url: DOC_EXEMPLO('CNH') },
  { id: 'd4', motoristaId: M1, freteId: 'f8', tipo: 'CNH', contentType: 'image/png', tamanhoBytes: 48_000, verificado: true, verificadoEm: iso(-200), ...semRecusa, ...emDia, criadoEm: iso(-2.6), url: DOC_EXEMPLO('CNH') },
  { id: 'd5', motoristaId: M1, freteId: 'f8', tipo: 'CRLV', contentType: 'image/png', tamanhoBytes: 52_000, verificado: true, verificadoEm: iso(-200), ...semRecusa, ...emDia, criadoEm: iso(-2.6), url: DOC_EXEMPLO('CRLV') },
  { id: 'd6', motoristaId: M3, freteId: 'f1', tipo: 'CRLV', contentType: 'image/png', tamanhoBytes: 61_000, verificado: false, verificadoEm: null, ...semRecusa, ...semValidade, criadoEm: iso(-0.1), url: DOC_EXEMPLO('CRLV') },
  { id: 'd17', motoristaId: M3, freteId: 'f1', tipo: 'CNH', contentType: 'image/png', tamanhoBytes: 46_000, verificado: true, verificadoEm: iso(-20), ...semRecusa, ...emDia, criadoEm: iso(-0.1), url: DOC_EXEMPLO('CNH') },
  { id: 'd7', motoristaId: M1, freteId: 'f2', tipo: 'COMPROVANTE', contentType: 'image/png', tamanhoBytes: 233_000, verificado: false, verificadoEm: null, ...semRecusa, ...semValidade, criadoEm: iso(-1.8), url: DOC_EXEMPLO('Comprovante de residência') },
  { id: 'd8', motoristaId: M1, freteId: 'f6', tipo: 'CRLV', contentType: 'image/jpeg', tamanhoBytes: 38_000, verificado: false, verificadoEm: null,
    recusadoEm: iso(-0.05), motivoRecusa: 'A foto cortou a placa e o ano do licenciamento. Mande o documento inteiro.', criadoEm: iso(-0.15), ...semValidade, url: DOC_EXEMPLO('CRLV') },
  // O cofre do motorista da demonstração: em dia, com o RNTRC perto de vencer e a apólice renovada esperando o
  // administrador. Na lista da ANTT só falta o rosto, que é o que a tela do frete pede antes de negociar.
  { id: 'd12', motoristaId: M1, freteId: null, tipo: 'APOLICE_RCTRC', contentType: 'application/pdf', tamanhoBytes: 290_000, verificado: true, verificadoEm: iso(-30), ...semRecusa, criadoEm: iso(-31), ...emDia, url: DOC_EXEMPLO('Apólice') },
  { id: 'd13', motoristaId: M1, freteId: null, tipo: 'APOLICE_RCDC', contentType: 'application/pdf', tamanhoBytes: 290_000, verificado: true, verificadoEm: iso(-30), ...semRecusa, criadoEm: iso(-31), ...emDia, url: DOC_EXEMPLO('Apólice') },
  { id: 'd14', motoristaId: M1, freteId: null, tipo: 'APOLICE_RCV', contentType: 'application/pdf', tamanhoBytes: 290_000, verificado: true, verificadoEm: iso(-30), ...semRecusa, criadoEm: iso(-31), ...emDia, url: DOC_EXEMPLO('Apólice') },
  { id: 'd9', motoristaId: M1, freteId: null, tipo: 'CNH', contentType: 'image/png', tamanhoBytes: 48_000, verificado: true, verificadoEm: iso(-30), ...semRecusa, criadoEm: iso(-31), ...emDia, url: DOC_EXEMPLO('CNH') },
  { id: 'd16', motoristaId: M2, freteId: 'f7', tipo: 'CRLV', contentType: 'image/png', tamanhoBytes: 47_000, verificado: true, verificadoEm: iso(-90), ...semRecusa, criadoEm: iso(-11), ...emDia, url: DOC_EXEMPLO('CRLV') },
  { id: 'd15', motoristaId: M1, freteId: null, tipo: 'CRLV', contentType: 'image/png', tamanhoBytes: 52_000, verificado: true, verificadoEm: iso(-30), ...semRecusa, criadoEm: iso(-31), ...emDia, url: DOC_EXEMPLO('CRLV') },
  { id: 'd10', motoristaId: M1, freteId: null, tipo: 'RNTRC', contentType: 'application/pdf', tamanhoBytes: 120_000, verificado: true, verificadoEm: iso(-30), ...semRecusa, criadoEm: iso(-31), validoAte: dataDaqui(18), vencido: false, url: DOC_EXEMPLO('RNTRC') },
  { id: 'd11', motoristaId: M1, freteId: null, tipo: 'APOLICE_RCTRC', contentType: 'application/pdf', tamanhoBytes: 310_000, verificado: false, verificadoEm: null, ...semRecusa, criadoEm: iso(-0.2), ...semValidade, url: DOC_EXEMPLO('Apólice RCTR-C') },
]
/** A regra da API (Documento.podeSerVistoPor): admin vê tudo, o motorista vê os dele, quem contratou só os do motorista aceito. */
export const CONTRATANTE_VE: StatusFrete[] = ['ACEITO', 'EM_TRANSITO', 'ENTREGUE', 'PAGO']
/** O frete é de quem tem este token? A empresa demo é a E1; a cliente demo, a U_CLIENTE. */
export const contratou = (f: Frete, token: string | undefined) =>
  token === 'demo-empresa' ? f.empresa?.id === E1 : token === 'demo-cliente' ? f.cliente?.id === U_CLIENTE : false
export function podeVer(doc: Documento, token: string | undefined) {
  if (token === 'demo-admin') return true
  if (token === 'demo-motorista') return doc.motoristaId === M1
  const f = fretes.find((x) => x.id === doc.freteId)
  return f != null && contratou(f, token) && f.motorista?.id === doc.motoristaId && CONTRATANTE_VE.includes(f.status) && !doc.recusadoEm
}
export const acessos: Record<string, AcessoDocumento[]> = {
  // A empresa abriu a CNH do frete aceito (f8): no f1 ela ainda não pode ver nada.
  d4: [{ usuarioId: U_EMPRESA, papel: 'EMPRESA', origem: '187.45.10.2', acessadoEm: iso(-2.4) }],
}
export const semUrl = ({ url: _url, ...doc }: Documento & { url: string }): Documento => doc

// ---------- dados da empresa ----------

export const dadosEmpresa: Record<string, Empresa> = {
  [E1]: { id: E1, cnpj: '11222333000181', razaoSocial: empresas[E1].razaoSocial, nomeFantasia: empresas[E1].nomeFantasia,
    tipo: 'EMBARCADOR', telefone: '1932104400', ativa: true, criadoEm: '2025-03-11T12:00:00Z', situacao: 'APROVADA', motivoRecusa: null },
}

/** Empresas novas na fila do admin. */
export const empresasPendentes: EmpresaPendente[] = [
  { id: 'e1000000-0000-0000-0000-0000000000a1', cnpj: '12345678000195', razaoSocial: 'Tijolos do Vale Ltda', nomeFantasia: 'Tijolos do Vale', tipo: 'EMBARCADOR', telefone: '1236001200',
    responsavel: { nome: 'Renata Moraes', cpfMascarado: '***.624.118-**', email: 'renata@tijolosdovale.exemplo', telefone: '12990001200' }, naFilaDesde: iso(-1.2) },
  { id: 'e1000000-0000-0000-0000-0000000000a2', cnpj: '98765432000198', razaoSocial: 'Serra Alta Agenciamento de Cargas Ltda', nomeFantasia: null, tipo: 'AGENCIADOR', telefone: '1130005600',
    responsavel: { nome: 'Diego Farias', cpfMascarado: '***.305.877-**', email: 'diego.farias@exemplo.com', telefone: '11990005600' }, naFilaDesde: iso(-0.2) },
]

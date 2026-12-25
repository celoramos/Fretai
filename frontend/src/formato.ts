import type { CategoriaVeiculo, Frete, Papel, StatusFrete, StatusProposta, TipoCarga, TipoEmpresa } from './api/tipos'

const brl = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
const brlCentavos = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const km = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

/**
 * Quem contratou o frete, dito para o motorista: o nome e como chamar na frase. Frete de cliente pessoa
 * física também passa pelo motorista, e "a empresa" ali seria mentira.
 */
export function contratante(f: Pick<Frete, 'empresa' | 'cliente' | 'publicadoPorAgenciador'>) {
  if (f.empresa) return { nome: f.empresa.nomeFantasia ?? f.empresa.razaoSocial, quem: f.publicadoPorAgenciador ? 'o agenciador' : 'a empresa' }
  return { nome: f.cliente?.nome ?? 'Cliente', quem: 'o cliente' }
}
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** O número com a palavra no singular ou no plural: "1 frete", "2 fretes". */
export const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** Iniciais do avatar, como no canvas: "Juliana Matos" vira JM; um nome só vira uma letra. */
export function iniciais(nome: string | null | undefined) {
  const partes = (nome ?? '').trim().split(/\s+/).filter(Boolean)
  if (!partes.length) return ''
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (partes[0][0] + ultima).toUpperCase()
}

/** Só o número; o "R$" é desenhado à parte, menor e mais claro (briefing, seção 4). Os centavos aparecem
 *  quando existem: com o adicional de feriado o total quase sempre tem, e é por ele que o frete fecha. */
export function reais(v: number) {
  const centavos = Math.round(v * 100)
  return (centavos % 100 === 0 ? brl : brlCentavos).format(centavos / 100)
}
/** Com os dois centavos sempre: só onde a conta tem de fechar com as linhas de baixo. */
export const reaisCentavos = (v: number) => brlCentavos.format(v)
export const quilometros = (v: number) => `${km.format(v)}\u00a0km`
export const porKm = (valor: number, distancia: number) => brlCentavos.format(valor / distancia)

/** O caminho de volta de lerReais, para preencher um campo: 27000 vira "27.000", 1500.5 vira "1.500,5".
 *  casas: o máximo de decimais (o CCD do piso ANTT tem 4). */
export const paraDigitar = (v: number, casas = 2) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: casas }).format(v)

/** Número digitado do jeito brasileiro: "4.850", "4850,50", "R$ 27.000". Vazio ou ilegível dá NaN. */
export function lerReais(texto: string) {
  const limpo = texto.replace(/R\$|\s/g, '')
  if (!limpo) return Number.NaN
  return Number(limpo.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'))
}

/** Peso digitado em kg: só os algarismos, até cinco. O corte vem depois da limpeza, senão colar "30.000" vira 3000. */
export const digitarKg = (texto: string) => texto.replace(/\D/g, '').slice(0, 5)

export const mesAno = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

/** CNPJ com a máscara da Receita. Serve também para o CNPJ com letras: a máscara é a mesma. */
export function cnpj(c: string) {
  const s = c.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  return s.length === 14 ? `${s.slice(0, 2)}.${s.slice(2, 5)}.${s.slice(5, 8)}/${s.slice(8, 12)}-${s.slice(12)}` : c
}

/** Telefone que a API guarda só com dígitos, de volta com o DDD entre parênteses. */
export function telefone(t: string) {
  const d = t.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return t
}

/** Link que disca o telefone. O +55 vale de qualquer lugar; 0800 e número curto só completam sem ele. */
export function linkDeLigacao(t: string) {
  const d = t.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  return /^[1-9]\d{9,10}$/.test(d) ? `tel:+55${d}` : `tel:${d}`
}

/** Hoje no fuso de quem está preenchendo, como o campo de data quer: a API recusa coleta no passado. */
export function hoje() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const dataCurta = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
const dataDe = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
/** "sáb, 14/11", como nos cartões do canvas. */
export const diaDaSemana = (iso: string) =>
  `${dataDe(iso).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}, ${diaMes(iso)}`
/** "14/11". */
export const diaMes = (iso: string) => dataDe(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
/** "15h40". */
export const horaMinuto = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

export type Tom = 'info' | 'faixa' | 'garantido' | 'perigo' | 'neutro' | 'alerta'

/** Seção 6 do briefing: o mesmo status fala diferente com o motorista e com quem contratou (empresa ou cliente). */
export const STATUS_FRETE: Record<StatusFrete, { motorista: string; contratante: string; tom: Tom }> = {
  PUBLICADO: { motorista: 'Aberto', contratante: 'Aguardando propostas', tom: 'info' },
  PROPOSTA_ENVIADA: { motorista: 'Em negociação', contratante: 'Com propostas', tom: 'faixa' },
  // Desvio do briefing ("Motorista a caminho da coleta"): no aceite o Pix ainda pode estar por pagar, e sem ele o
  // motorista não sai. Quem sabe do Pix usa situacaoParaMotorista (situacao.ts).
  ACEITO: { motorista: 'Fechado com você', contratante: 'Fechado com o motorista', tom: 'info' },
  EM_TRANSITO: { motorista: 'Em viagem', contratante: 'Em trânsito', tom: 'faixa' },
  ENTREGUE: { motorista: 'Entregue, saldo em análise', contratante: 'Entregue', tom: 'garantido' },
  PAGO: { motorista: 'Pago', contratante: 'Concluído e pago', tom: 'garantido' },
  CANCELADO: { motorista: 'Cancelado', contratante: 'Cancelado', tom: 'perigo' },
}

/** Ordem dos marcos na estrada; CANCELADO sai da estrada e não é marco. */
export const STATUS_PROPOSTA: Record<StatusProposta, { rotulo: string; tom: Tom }> = {
  ENVIADA: { rotulo: 'Aguardando resposta', tom: 'faixa' },
  ACEITA: { rotulo: 'Aceita', tom: 'garantido' },
  RECUSADA: { rotulo: 'Recusada', tom: 'neutro' },
  RETIRADA: { rotulo: 'Retirada', tom: 'neutro' },
}

export const TIPO_EMPRESA: Record<TipoEmpresa, string> = {
  EMBARCADOR: 'Embarcador (dono da carga)',
  AGENCIADOR: 'Agenciador de cargas',
}

export const PAPEL: Record<Papel, string> = {
  CLIENTE: 'Cliente', EMPRESA: 'Empresa', MOTORISTA: 'Motorista', ADMIN: 'Fretaí',
}

/** Tipos de caminhão da API (enum TipoVeiculo), do maior para o menor; eixos é o padrão do tipo. */
export const TIPOS_CAMINHAO = [
  { valor: 'RODOTREM', rotulo: 'Rodotrem', eixos: 9 },
  { valor: 'BITREM', rotulo: 'Bitrem', eixos: 7 },
  { valor: 'CARRETA_LS', rotulo: 'Carreta LS', eixos: 6 },
  { valor: 'VANDERLEIA', rotulo: 'Vanderleia', eixos: 6 },
  { valor: 'CARRETA', rotulo: 'Carreta', eixos: 5 },
  { valor: 'BITRUCK', rotulo: 'Bitruck', eixos: 4 },
  { valor: 'TRUCK', rotulo: 'Truck', eixos: 3 },
  { valor: 'TOCO', rotulo: 'Toco', eixos: 2 },
  { valor: 'VUC', rotulo: 'VUC', eixos: 2 },
  { valor: 'TRES_QUARTOS', rotulo: '3/4', eixos: 2 },
] as const

/** Carrocerias da API (enum TipoCarroceria). */
export const CARROCERIAS = [
  { valor: 'BAU', rotulo: 'Baú' },
  { valor: 'BAU_FRIGORIFICO', rotulo: 'Baú frigorífico' },
  { valor: 'SIDER', rotulo: 'Sider' },
  { valor: 'CACAMBA', rotulo: 'Caçamba' },
  { valor: 'GRADE_BAIXA', rotulo: 'Grade baixa' },
  { valor: 'GRANELEIRO', rotulo: 'Graneleiro' },
  { valor: 'PRANCHA', rotulo: 'Prancha' },
  { valor: 'TANQUE', rotulo: 'Tanque' },
  { valor: 'CEGONHA', rotulo: 'Cegonha' },
] as const

/** Tipos de carga da tabela ANTT (enum TipoCargaAntt), com o nome que a API usa. */
export const CARGAS_ANTT = [
  { valor: 'CARGA_GERAL', rotulo: 'Carga geral' },
  { valor: 'GRANEL_SOLIDO', rotulo: 'Granel sólido' },
  { valor: 'GRANEL_LIQUIDO', rotulo: 'Granel líquido' },
  { valor: 'FRIGORIFICADA', rotulo: 'Frigorificada ou aquecida' },
  { valor: 'CONTEINERIZADA', rotulo: 'Conteinerizada' },
  { valor: 'NEOGRANEL', rotulo: 'Neogranel' },
  { valor: 'GRANEL_PRESSURIZADA', rotulo: 'Carga granel pressurizada' },
  { valor: 'PERIGOSA_CARGA_GERAL', rotulo: 'Perigosa (carga geral)' },
  { valor: 'PERIGOSA_GRANEL_SOLIDO', rotulo: 'Perigosa (granel sólido)' },
  { valor: 'PERIGOSA_GRANEL_LIQUIDO', rotulo: 'Perigosa (granel líquido)' },
  { valor: 'PERIGOSA_FRIGORIFICADA', rotulo: 'Perigosa (frigorificada ou aquecida)' },
  { valor: 'PERIGOSA_CONTEINERIZADA', rotulo: 'Perigosa (conteinerizada)' },
] as const

const rotulo = (lista: readonly { valor: string; rotulo: string }[], v: string) => lista.find((x) => x.valor === v)?.rotulo ?? v
/** Veículo sem os dados de caminhão (o de frete avulso) não tem tipo nem carroceria: sai vazio. */
export const veiculo = (v: string | null) => (v ? rotulo(TIPOS_CAMINHAO, v) : '')
export const carroceria = (c: string | null) => (c ? rotulo(CARROCERIAS, c) : '')
export const carga = (c: string) => rotulo(CARGAS_ANTT, c)

/** Os três tamanhos de veículo, do menor para o maior, com os textos do canvas (Cliente-Veiculo). */
export const CATEGORIAS: Record<CategoriaVeiculo, { nome: string; cabe: string; exemplo: string; exigencia: string }> = {
  UTILITARIO: { nome: 'Utilitário', cabe: 'Pequenos volumes, um ou dois eletrodomésticos.', exemplo: 'Fiorino, Kangoo', exigencia: 'qualquer veículo' },
  VAN: { nome: 'Van ou furgão', cabe: 'Mudança de quitinete ou de um quarto.', exemplo: 'Master, Ducato, Sprinter', exigencia: 'van, furgão ou caminhão' },
  CAMINHAO: { nome: 'Caminhão', cabe: 'Mudança de casa, material de obra.', exemplo: '3/4, toco, baú', exigencia: 'caminhão' },
}
export const ORDEM_CATEGORIAS: CategoriaVeiculo[] = ['UTILITARIO', 'VAN', 'CAMINHAO']

/** A regra de CategoriaVeiculo.leva da API: o veículo leva o frete que pede o tamanho dele ou um menor. */
export const levaCategoria = (doVeiculo: CategoriaVeiculo, exigida: CategoriaVeiculo | null) =>
  exigida == null || ORDEM_CATEGORIAS.indexOf(doVeiculo) >= ORDEM_CATEGORIAS.indexOf(exigida)

/** A regra de CategoriaVeiculo.suporta da API: peso máximo de cada tamanho; caminhão não tem teto. */
export const CAPACIDADE_KG: Record<CategoriaVeiculo, number | null> = { UTILITARIO: 700, VAN: 1500, CAMINHAO: null }
export const suportaPeso = (doVeiculo: CategoriaVeiculo, pesoKg: number | null) => {
  const teto = CAPACIDADE_KG[doVeiculo]
  return pesoKg == null || teto == null || pesoKg <= teto
}

export const TIPOS_CARGA: Record<TipoCarga, string> = {
  MUDANCA: 'Mudança',
  MOVEIS: 'Móveis e eletros',
  CAIXAS: 'Caixas e volumes',
  OBRA: 'Material de obra',
  OUTRO: 'Outro',
}

/** Peso aproximado, como no canvas. O pedido manda o limite de cima da faixa; a última pede o peso. */
export const FAIXAS_PESO = [
  { rotulo: 'Até 200 kg', kg: 200 },
  { rotulo: 'De 200 a 700 kg', kg: 700 },
  { rotulo: 'De 700 kg a 1,5 t', kg: 1500 },
  { rotulo: 'Mais de 1,5 t', kg: null },
] as const

/** O peso do pedido dito como a faixa que a pessoa escolheu; acima de 1,5 t, o peso que ela digitou. */
export function faixaDoPeso(kg: number) {
  const faixa = FAIXAS_PESO.find((f) => f.kg != null && kg <= f.kg)
  return faixa ? faixa.rotulo : `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(kg / 1000)} t`
}

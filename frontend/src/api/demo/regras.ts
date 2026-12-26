/** As contas e validações que a API faz: calculadora, piso ANTT, publicar e pedir frete. */
import type { Coeficiente, Endereco, Frete } from '../tipos'
import { precoNoDia, verificarData } from './calendario.ts'
import { data, distanciaReta, E1, ev, eventos, frete, freteCliente, fretes, iso, M1, U_CLIENTE } from './semente.ts'

/** A mesma conta da API (precificacao): diesel pelo consumo, mais pedágio e outros; piso com o coeficiente de exemplo. */
function errosDaConta(km: number, consumo: number, diesel: number) {
  const erros: Record<string, string> = {}
  if (!(km > 0)) erros.distanciaKm = 'A distância deve ser maior que zero.'
  if (!(consumo > 0)) erros.consumoKmPorLitro = 'O consumo deve ser maior que zero.'
  if (!(diesel > 0)) erros.precoDieselLitro = 'O preço do diesel deve ser maior que zero.'
  return erros
}

/** Os eixos que a tabela da ANTT tem para cada carga (migração V22). Fora deles não há piso. */
const eixosComPiso = (carga: string) =>
  carga === 'GRANEL_PRESSURIZADA' ? [5, 6, 9] : carga.endsWith('CONTEINERIZADA') ? [3, 4, 5, 6, 7, 9] : [2, 3, 4, 5, 6, 7, 9]

/** O piso de exemplo, só quando o pedido traz o tipo de carga e os eixos. */
function pisoDaConta(b: Record<string, unknown>, km: number) {
  const eixos = b.numeroEixos == null ? null : Number(b.numeroEixos)
  return b.tipoCargaAntt && eixos && eixosComPiso(String(b.tipoCargaAntt)).includes(eixos)
    ? { valor: Math.round(km * (1.2 + eixos * 1.05) + 480), tipoCarga: String(b.tipoCargaAntt), numeroEixos: eixos, distanciaKm: km, fonte: 'Exemplo', coeficientesDeExemplo: true }
    : null
}

export function calcular(b: Record<string, unknown>) {
  const km = Number(b.distanciaKm)
  const consumo = Number(b.consumoKmPorLitro)
  const diesel = Number(b.precoDieselLitro)
  const erros = errosDaConta(km, consumo, diesel)
  if (Object.keys(erros).length) return { erros }
  const litros = Math.round((km / consumo) * 100) / 100
  const combustivel = Math.round(litros * diesel * 100) / 100
  const pedagio = Number(b.pedagio ?? 0)
  const outros = Number(b.outrosCustos ?? 0)
  const total = Math.round((combustivel + pedagio + outros) * 100) / 100
  const piso = pisoDaConta(b, km)
  const oferecido = b.valorOferecido == null ? null : Number(b.valorOferecido)
  return {
    resultado: {
      custo: { distanciaKm: km, litros, combustivel, pedagio, outros, total }, piso, valorOferecido: oferecido,
      margem: oferecido == null ? null : Math.round((oferecido - total) * 100) / 100, abaixoDoPiso: piso != null && oferecido != null && oferecido < piso.valor,
    },
  }
}

// ---------- publicar frete ----------

/** A API resolve o CEP num serviço de endereço; a demonstração usa a região pelo começo do CEP. */
export const REGIOES: [RegExp, string, string, number, number][] = [
  [/^0/, 'São Paulo', 'SP', -23.55, -46.63], [/^11/, 'Santos', 'SP', -23.95, -46.33], [/^12/, 'São José dos Campos', 'SP', -23.2, -45.88],
  [/^13/, 'Campinas', 'SP', -22.9, -47.06], [/^1/, 'Sorocaba', 'SP', -23.5, -47.46], [/^2[0-8]/, 'Rio de Janeiro', 'RJ', -22.9, -43.2],
  [/^29/, 'Vitória', 'ES', -20.32, -40.34], [/^3/, 'Belo Horizonte', 'MG', -19.92, -43.94], [/^4/, 'Salvador', 'BA', -12.97, -38.5],
  [/^5/, 'Recife', 'PE', -8.05, -34.9], [/^6/, 'Fortaleza', 'CE', -3.73, -38.52], [/^7[0-3]/, 'Brasília', 'DF', -15.79, -47.88],
  [/^7/, 'Goiânia', 'GO', -16.68, -49.25], [/^8[0-7]/, 'Curitiba', 'PR', -25.43, -49.27], [/^8/, 'Florianópolis', 'SC', -27.6, -48.55],
  [/^9/, 'Porto Alegre', 'RS', -30.03, -51.23],
]
export function enderecoDoCep(pedido: Record<string, unknown>): Endereco {
  const cep = String(pedido.cep ?? '')
  const [, cidade, uf, lat, lng] = REGIOES.find(([r]) => r.test(cep)) ?? REGIOES[0]
  const numero = (pedido.numero as string | null) ?? null
  return {
    cep, logradouro: null, numero, complemento: (pedido.complemento as string | null) ?? null, bairro: null, cidade, uf,
    pontoReferencia: (pedido.pontoReferencia as string | null) ?? null,
    enderecoCompleto: `CEP ${cep}${numero ? `, ${numero}` : ''} - ${cidade}/${uf}`, latitude: lat, longitude: lng,
  }
}
export function errosDaPublicacao(b: Record<string, unknown>) {
  const erros: Record<string, string> = {}
  const cep = (x: unknown) => /^\d{5}-?\d{3}$/.test(String((x as Record<string, unknown> | undefined)?.cep ?? ''))
  if (!cep(b.coleta)) erros['coleta.cep'] = 'CEP inválido. Use 00000-000 ou 00000000.'
  if (!cep(b.entrega)) erros['entrega.cep'] = 'CEP inválido. Use 00000-000 ou 00000000.'
  if (!b.dataColeta) erros.dataColeta = 'A data da coleta é obrigatória.'
  else if (String(b.dataColeta) < data(0)) erros.dataColeta = 'A data da coleta não pode estar no passado.'
  if (!String(b.descricaoCarga ?? '').trim()) erros.descricaoCarga = 'A descrição da carga é obrigatória.'
  if (!String(b.especieCarga ?? '').trim()) erros.especieCarga = 'A espécie da carga é obrigatória.'
  if (!(Number(b.pesoKg) > 0)) erros.pesoKg = 'O peso deve ser maior que zero.'
  else if (Number(b.pesoKg) > 74000) erros.pesoKg = 'Peso acima do maior peso bruto total permitido (74 t).'
  if (b.valorACombinar !== (b.valor == null)) erros.valorCoerente = 'Informe o valor ou marque como "a combinar" (um dos dois, nunca ambos).'
  return erros
}
export const EIXOS: Record<string, number> = { RODOTREM: 9, BITREM: 7, CARRETA_LS: 6, VANDERLEIA: 6, CARRETA: 5, BITRUCK: 4, TRUCK: 3, TOCO: 2, VUC: 2, TRES_QUARTOS: 2 }
const digitosDoCep = (cep: unknown) => String(cep ?? '').replace(/\D/g, '')

/**
 * Os campos do frete que saem do pedido de publicar ou editar, com distância e piso recalculados.
 * Na edição, CEP igual ao de antes mantém o endereço (a região pelo prefixo do CEP é grosseira e
 * trocaria Limeira por Campinas), e rota e caminhões iguais mantêm distância e piso, como na API.
 */
const ponta = (pedido: Record<string, unknown>, antes: Endereco | undefined): Endereco =>
  antes && digitosDoCep(antes.cep) === digitosDoCep(pedido.cep)
    ? { ...antes, numero: (pedido.numero as string | null) ?? null, complemento: (pedido.complemento as string | null) ?? null,
        pontoReferencia: (pedido.pontoReferencia as string | null) ?? null }
    : enderecoDoCep(pedido)

/** Eixos do menor caminhão aceito, como na API; com a mesma rota e os mesmos caminhões, o piso de antes. */
function precoDaPublicacao(tipos: string[], distanciaKm: number, mesmaRota: boolean, anterior?: Frete) {
  const eixos = tipos.length ? Math.min(...tipos.map((t) => EIXOS[t] ?? 5)) : 2
  const mesmosCaminhoes = anterior != null && [...tipos].sort().join() === [...anterior.veiculosAceitos].sort().join()
  const pisoMinimo = mesmaRota && mesmosCaminhoes && anterior.preco?.pisoMinimo != null
    ? anterior.preco.pisoMinimo : Math.round(distanciaKm * (1.2 + eixos * 1.05) + 480)
  return { eixos, pisoMinimo }
}

/** Um frete que já fez esta rota: a distância dele vale mais que a conta pela região do CEP. */
function daMesmaRota(b: Record<string, unknown>) {
  const [coleta, entrega] = [b.coleta, b.entrega].map((p) => digitosDoCep((p as Record<string, unknown>).cep))
  return fretes.find((f) => f.empresa && digitosDoCep(f.coleta.cep) === coleta && digitosDoCep(f.entrega.cep) === entrega)
}

/** A prévia de quem está preenchendo o frete: as mesmas contas de publicar, sem guardar nada. */
export function previaDoFrete(q: URLSearchParams) {
  const b = { coleta: { cep: q.get('coletaCep') }, entrega: { cep: q.get('entregaCep') }, veiculosAceitos: q.getAll('veiculosAceitos'), valorACombinar: true, dataColeta: data(1) }
  const m = montarFrete(b, daMesmaRota(b))
  const lugar = (e: Endereco) => ({ cidade: e.cidade, uf: e.uf })
  return {
    coleta: lugar(m.coleta), entrega: lugar(m.entrega), distanciaKm: m.distanciaKm, distanciaEstimada: m.distanciaEstimada,
    pisoMinimo: m.preco.pisoMinimo, eixosConsiderados: m.preco.eixosConsiderados, coeficientesDeExemplo: true,
  }
}

const ouZero = (v: unknown) => Number(v ?? 0)

export function montarFrete(b: Record<string, unknown>, anterior?: Frete) {
  const coleta = ponta(b.coleta as Record<string, unknown>, anterior?.coleta)
  const entrega = ponta(b.entrega as Record<string, unknown>, anterior?.entrega)
  const mesmaRota = anterior != null && coleta.cep === anterior.coleta.cep && entrega.cep === anterior.entrega.cep
  const reta = distanciaReta(coleta, entrega)
  const distanciaKm = mesmaRota && anterior.distanciaKm != null ? anterior.distanciaKm : Math.max(30, Math.round(reta * 1.25))
  const tipos = (b.veiculosAceitos as string[] | undefined) ?? []
  const { eixos, pisoMinimo } = precoDaPublicacao(tipos, distanciaKm, mesmaRota, anterior)
  const valor = b.valorACombinar ? null : Number(b.valor)
  const dia = verificarData(String(b.dataColeta))
  const noDia = precoNoDia(valor, dia.feriado)
  return {
    coleta, entrega, dataColeta: String(b.dataColeta),
    descricaoCarga: String(b.descricaoCarga), especieCarga: String(b.especieCarga), tipoCargaAntt: String(b.tipoCargaAntt), pesoKg: Number(b.pesoKg),
    valor, ...noDia, valorACombinar: Boolean(b.valorACombinar), adiantamentoAnunciado: ouZero(b.adiantamentoPercentual), veiculosAceitos: tipos,
    carroceriasAceitas: (b.carroceriasAceitas as string[] | undefined) ?? [], exigeRastreador: Boolean(b.exigeRastreador), complemento: Boolean(b.complemento),
    exigirRostoNaSaida: Boolean(b.exigirRostoNaSaida),
    feriado: dia.feriado, nomeFeriado: dia.nomeFeriado, domingo: dia.domingo, distanciaKm, distanciaEstimada: mesmaRota ? anterior.distanciaEstimada : true,
    preco: { coeficientesDeExemplo: true, eixosConsiderados: eixos, pisoMinimo, abaixoDoPiso: noDia.valorTotal != null && noDia.valorTotal < pisoMinimo, acimaDaMedia: false, mediaRotaPorKm: null },
  } satisfies Partial<Frete>
}
export function publicar(b: Record<string, unknown>): Frete {
  const novo = frete({ id: `f${fretes.length + 1}`, status: 'PUBLICADO', criadoEm: iso(0), ...montarFrete(b, daMesmaRota(b)) })
  fretes.push(novo)
  eventos[novo.id] = [ev(null, 'PUBLICADO', 'EMPRESA', 0)]
  return novo
}

// ---------- pedir frete (cliente pessoa física) ----------

/** As mesmas mensagens de SolicitarFreteRequest. */
export function errosDoPedido(b: Record<string, unknown>) {
  const erros: Record<string, string> = {}
  conferirOndeEQuem(b, erros)
  conferirCargaEData(b, erros)
  return erros
}
function conferirOndeEQuem(b: Record<string, unknown>, erros: Record<string, string>) {
  const cep = (x: unknown) => /^\d{5}-?\d{3}$/.test(String((x as Record<string, unknown> | undefined)?.cep ?? ''))
  if (!cep(b.coleta)) erros['coleta.cep'] = 'CEP inválido. Use 00000-000 ou 00000000.'
  if (!cep(b.entrega)) erros['entrega.cep'] = 'CEP inválido. Use 00000-000 ou 00000000.'
  if (!String(b.nomeDestinatario ?? '').trim()) erros.nomeDestinatario = 'O nome do destinatário é obrigatório.'
  if (!String(b.telefoneDestinatario ?? '').trim()) erros.telefoneDestinatario = 'O telefone do destinatário é obrigatório.'
  if (!String(b.descricaoCarga ?? '').trim()) erros.descricaoCarga = 'A descrição da carga é obrigatória.'
}
function conferirCargaEData(b: Record<string, unknown>, erros: Record<string, string>) {
  if (!(Number(b.pesoKg) > 0)) erros.pesoKg = 'O peso deve ser maior que zero.'
  else if (Number(b.pesoKg) > 50000) erros.pesoKg = 'Peso acima do limite da plataforma (50 t).'
  if (!(Number(b.valor) > 0)) erros.valor = 'O valor deve ser maior que zero.'
  if (!b.dataColeta) erros.dataColeta = 'A data da coleta é obrigatória.'
  else if (String(b.dataColeta) < data(0)) erros.dataColeta = 'A data da coleta não pode estar no passado.'
  if (!['UTILITARIO', 'VAN', 'CAMINHAO'].includes(String(b.categoriaVeiculo))) erros.categoriaVeiculo = 'Escolha o tamanho do veículo.'
  if (!['MUDANCA', 'MOVEIS', 'CAIXAS', 'OBRA', 'OUTRO'].includes(String(b.tipoCarga))) erros.tipoCarga = 'Escolha o que vai levar.'
}
export function pedir(b: Record<string, unknown>): Frete {
  const coleta = enderecoDoCep(b.coleta as Record<string, unknown>)
  const entrega = enderecoDoCep(b.entrega as Record<string, unknown>)
  const reta = distanciaReta(coleta, entrega)
  const valor = Number(b.valor)
  const dia = verificarData(String(b.dataColeta))
  const novo = freteCliente({
    id: `f${fretes.length + 1}`, status: 'PUBLICADO', criadoEm: iso(0), coleta, entrega, dataColeta: String(b.dataColeta),
    nomeDestinatario: String(b.nomeDestinatario).trim(), telefoneDestinatario: String(b.telefoneDestinatario).trim(),
    descricaoCarga: String(b.descricaoCarga).trim(), pesoKg: Number(b.pesoKg), valor,
    categoriaVeiculo: b.categoriaVeiculo as Frete['categoriaVeiculo'], tipoCarga: b.tipoCarga as Frete['tipoCarga'],
    exigirRostoNaSaida: Boolean(b.exigirRostoNaSaida),
    feriado: dia.feriado, nomeFeriado: dia.nomeFeriado, domingo: dia.domingo,
    distanciaKm: Math.max(5, Math.round(reta * 1.25)), distanciaEstimada: true,
  })
  fretes.push(novo)
  eventos[novo.id] = [ev(null, 'PUBLICADO', 'CLIENTE', 0)]
  return novo
}

// ---------- piso ANTT ----------

/** Os mesmos valores de exemplo da migração V8 (ccd = 1 + 0,5 × eixos; cc = 100 + 50 × eixos), para cada carga e eixo da tabela. */
export const coeficientes: Coeficiente[] = ['CARGA_GERAL', 'GRANEL_SOLIDO', 'GRANEL_LIQUIDO', 'FRIGORIFICADA', 'CONTEINERIZADA', 'NEOGRANEL',
  'GRANEL_PRESSURIZADA', 'PERIGOSA_CARGA_GERAL', 'PERIGOSA_GRANEL_SOLIDO', 'PERIGOSA_GRANEL_LIQUIDO', 'PERIGOSA_FRIGORIFICADA',
  'PERIGOSA_CONTEINERIZADA'].flatMap((tipoCarga) => eixosComPiso(tipoCarga).map((numeroEixos) => ({
  tipoCarga, numeroEixos, ccd: 1 + numeroEixos * 0.5, cc: 100 + numeroEixos * 50, fonte: 'EXEMPLO', exemplo: true, atualizadoEm: iso(-30),
})))

/** O que ainda prende a conta, com o texto da API. Aqui só os fretes: a API também espera o dinheiro que está a caminho. */
export function pendenciaDaConta(papel: string) {
  const meu = (f: Frete) => (papel === 'MOTORISTA' ? f.motorista?.id === M1 : papel === 'EMPRESA' ? f.empresa?.id === E1 : f.cliente?.id === U_CLIENTE)
  const aberto = fretes.find((f) => meu(f) && f.status !== 'PAGO' && f.status !== 'CANCELADO')
  return aberto ? `Você tem um frete em aberto, ${aberto.coleta.cidade} → ${aberto.entrega.cidade}. Espere terminar ou cancele, e aí feche a conta.` : null
}

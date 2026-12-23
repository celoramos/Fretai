import type { Frete, VeiculoResumo } from '../api/tipos'
import { CATEGORIAS, carroceria as nomeDaCarroceria, veiculo as nomeDoTipo } from '../formato.ts'
import { ALTAS, CARROCERIA } from './carrocerias.ts'
import { CHAO, caixa, disco, grupo, linha, n, type Forma } from './traco.ts'

/** Tipo (enum TipoVeiculo, ou UTILITARIO e VAN) e carroceria (enum TipoCarroceria) do veículo a desenhar. */
export interface Modelo { tipo: string; carroceria: string }
export interface Desenho { largura: number; formas: Forma[] }

function roda(x: number, r = 5.1): Forma[] {
  const y = CHAO - r
  const furos: Forma = { f: 'circle', c: 'd-furo', x: n(x), y: n(y), r: n(r * 0.37), traco: n(r * 0.15), tracejado: `${n(r * 0.2)} ${n(r * 0.265)}` }
  return [disco('d-pneu', x, y, r), grupo('d-roda', [disco('d-aro', x, y, r * 0.6), furos])]
}

/** Cabine avançada, a do caminhão brasileiro. frente: x do para-choque; eixo: x do eixo da frente. */
function cabine(m: { frente: number; comprimento: number; altura: number; eixo: number; raio: number; defletor: number }): Forma[] {
  const { frente: f, comprimento: l, altura: h, eixo, raio: r, defletor } = m
  const fundo = f - l
  const teto = CHAO - h
  const arco = r + 1.5
  const janela = fundo + l * (l > 21 ? 0.4 : 0.24)
  const corpo = [
    linha('d-cabine', `M${fundo} ${CHAO - r * 1.7}V${teto + 2.4}Q${fundo} ${teto} ${fundo + 2.4} ${teto}H${f - l * 0.33}Q${f - l * 0.16} ${teto} ${f - l * 0.12} ${teto + h * 0.1}L${f - 0.4} ${teto + h * 0.46}Q${f} ${teto + h * 0.48} ${f} ${teto + h * 0.52}V${CHAO - 5}Q${f} ${CHAO - 3.2} ${f - 1.8} ${CHAO - 3.2}H${eixo + arco}V${CHAO - r}A${arco} ${arco} 0 0 0 ${eixo - arco} ${CHAO - r}V${CHAO - r * 1.7}Z`),
    linha('d-vidro', `M${janela} ${teto + h * 0.15}H${f - l * 0.2}L${f - l * 0.1} ${teto + h * 0.43}H${janela}Z`),
    linha('d-vinco', `M${janela - 1.2} ${teto + h * 0.1}V${CHAO - r * 2 - 2.6}M${f - l * 0.09} ${teto + h * 0.5}V${CHAO - r * 2 - 1}M${janela + 1} ${teto + h * 0.54}h${l * 0.13}M${eixo + arco + 0.8} ${CHAO - 6.6}H${f - 0.4}`),
    caixa('d-chassi', f - l * 0.13, teto + h * 0.16, l * 0.07, h * 0.19, 0.6), caixa('d-farol', f - l * 0.13, CHAO - 11.4, l * 0.1, 2.6, 0.7),
  ]
  if (!defletor) return corpo
  return [linha('d-cabine', `M${fundo} ${teto + 3}V${teto - defletor + 1}Q${fundo} ${teto - defletor} ${fundo + 1.4} ${teto - defletor}Q${fundo + l * 0.42} ${teto - defletor + 0.6} ${f - l * 0.3} ${teto + 1}Z`), ...corpo]
}

/** Proteção lateral entre os eixos, quando há vão para ela. */
const protecao = (a: number, b: number): Forma[] => (b - a > 12 ? [linha('d-protecao', `M${a} ${CHAO - 8}H${b}M${a} ${CHAO - 5.4}H${b}`)] : [])
const pePatola = (x: number, y: number) => linha('d-chassi', `M${x} ${y}h2.2v${CHAO - y - 8}h1.4v1.6h-5v-1.6h1.4Z`)

type Monta = (carroceria: string) => Forma[]

/** Caminhão de chassi único. frente: distância dos eixos dianteiros ao para-choque; tras: x dos eixos de trás. */
const rigido = (m: { L: number; cabine: [comprimento: number, altura: number]; raio: number; frente: number[]; tras: number[]; piso: number; teto: number }): Monta => (corpo) => {
  const [l, h] = m.cabine
  const x1 = m.L - l - 2
  const piso = CHAO - m.piso
  const frente = m.frente.map((d) => m.L - d)
  const ultimo = Math.max(...m.tras)
  const alta = ALTAS.includes(corpo)
  return [
    caixa('d-chassi', 1, piso, m.L - l * 0.6, 2.6), ...protecao(ultimo + m.raio + 3, Math.min(...frente) - m.raio - 3), caixa('d-chassi', 0.6, CHAO - 7.6, 1.6, 4.4),
    ...CARROCERIA[corpo]({ x0: 0, x1, piso, teto: CHAO - m.teto, eixo: ultimo }), ...(alta ? [linha('d-refletivo', `M2 ${piso + 1.2}H${x1 - 2}`)] : []),
    ...cabine({ frente: m.L, comprimento: l, altura: h, eixo: frente[0], raio: m.raio, defletor: alta && m.teto - h > 5 ? Math.min(m.teto - h - 2, 6) : 0 }),
    ...[...m.tras, ...frente].flatMap((x) => roda(x, m.raio)),
  ]
}

/** Cavalo mecânico com uma ou duas carretas. tracao: distância dos eixos de tração ao eixo da frente. */
const articulado = (m: { L: number; tracao: number[]; carretas: { de: number; ate: number; eixos: number[] }[] }): Monta => (corpo) => {
  const eixoFrente = m.L - 14
  const piso = CHAO - 12.4
  const tracao = m.tracao.map((d) => eixoFrente - d)
  const primeira = Math.min(...tracao)
  const ultima = Math.max(...tracao)
  const alta = ALTAS.includes(corpo)
  const carreta = ({ de, ate, eixos }: (typeof m.carretas)[number], i: number): Forma[] => {
    const eixo = eixos[eixos.length - 1]
    return [
      ...(corpo === 'PRANCHA' ? [] : [caixa('d-chassi', de, piso, ate - de, 2.4)]), ...CARROCERIA[corpo]({ x0: de, x1: ate, piso, teto: 4, eixo }),
      ...(alta ? [linha('d-refletivo', `M${de + 2} ${piso + 1.2}H${ate - 2}`)] : []),
      ...(i === 0 && corpo !== 'PRANCHA' ? [pePatola(primeira - 17, piso + 2), ...protecao(eixo + 9, primeira - 20)] : []),
      ...(de < 1 ? [caixa('d-chassi', de + 0.6, CHAO - 7.8, 1.6, 4.6)] : []),
    ]
  }
  return [
    caixa('d-chassi', primeira - 8, CHAO - 10.8, m.L - 12 - primeira, 2.8), caixa('d-tanque', ultima + 7.4, CHAO - 10, eixoFrente - ultima - 15.4, 6, 1.6),
    ...m.carretas.flatMap(carreta),
    ...cabine({ frente: m.L, comprimento: 23, altura: 37, eixo: eixoFrente, raio: 5.1, defletor: alta || corpo === 'CEGONHA' ? 4 : 0 }),
    ...[...m.carretas.flatMap((c) => c.eixos), ...tracao, eixoFrente].flatMap((x) => roda(x)),
  ]
}

const arcoDaRoda = (x: number, r: number) => `H${x + r + 0.9}A${r + 0.9} ${r + 0.9} 0 0 0 ${x - r - 0.9} ${CHAO - 2.8}`
const furgao = (m: { L: number; corpo: string; frente: string; janela: string; linhas: string; rodas: number[]; raio: number }): Monta => () => [
  linha('d-bau', m.corpo), linha('d-cabine', m.frente), linha('d-vidro', m.janela), linha('d-linha', m.linhas),
  linha('d-chassi', `M${m.L - 7} ${CHAO - 5.2}H${m.L - 0.6}V${CHAO - 4}Q${m.L - 0.6} ${CHAO - 2.8} ${m.L - 1.8} ${CHAO - 2.8}H${m.L - 6}Z`),
  ...m.rodas.flatMap((x) => roda(x, m.raio)),
]

const G = CHAO
/** O capô e o para-brisa, comuns ao contorno inteiro e ao recorte da cabine. */
const FRENTE_UTILITARIO = `H25.4Q29.6 ${G - 18.6} 32.4 ${G - 13.4}L40.6 ${G - 11.2}Q43.4 ${G - 10.2} 43.4 ${G - 7}V${G - 4}Q43.4 ${G - 2.8} 42.2 ${G - 2.8}${arcoDaRoda(35, 3)}`
const FRENTE_VAN = `H42Q46.6 ${G - 24.8} 49 ${G - 21}L54.2 ${G - 13.2}L59 ${G - 11.4}Q61.4 ${G - 10.4} 61.4 ${G - 7.4}V${G - 4}Q61.4 ${G - 2.8} 60.2 ${G - 2.8}${arcoDaRoda(51, 3.5)}`

/** Comprimentos do mercado, em decímetros. Os eixos somam os de TIPOS_CAMINHAO (e do enum da API): há teste para isso. */
const FROTA: Record<string, [largura: number, monta: Monta]> = {
  UTILITARIO: [44, furgao({
    L: 44, rodas: [9.4, 35], raio: 3,
    corpo: `M.6 ${G - 4}V${G - 16.6}Q.6 ${G - 19} 3 ${G - 19}${FRENTE_UTILITARIO}${arcoDaRoda(9.4, 3)}H1.8Q.6 ${G - 2.8} .6 ${G - 4}Z`,
    frente: `M22 ${G - 19}${FRENTE_UTILITARIO}H22Z`, janela: `M23.6 ${G - 16.8}H25.8Q28 ${G - 16.6} 30.4 ${G - 12.4}H23.6Z`,
    linhas: `M22 ${G - 18}V${G - 4}M31.4 ${G - 12}V${G - 7}M2 ${G - 9.6}H21M24 ${G - 10.4}h2.4`,
  })],
  VAN: [62, furgao({
    L: 62, rodas: [13, 51], raio: 3.5,
    corpo: `M.6 ${G - 4}V${G - 22.6}Q.6 ${G - 25} 3 ${G - 25}${FRENTE_VAN}${arcoDaRoda(13, 3.5)}H1.8Q.6 ${G - 2.8} .6 ${G - 4}Z`,
    frente: `M40.6 ${G - 25}${FRENTE_VAN}H40.6Z`, janela: `M42.4 ${G - 21.8}H45.6Q46.8 ${G - 21.6} 47.6 ${G - 20.2}L52 ${G - 13.4}H42.4Z`,
    linhas: `M40.6 ${G - 23.4}V${G - 4}M22 ${G - 23.4}V${G - 5}M53.2 ${G - 12.6}V${G - 8}M2 ${G - 10}H39M43 ${G - 11}h2.6M37 ${G - 13}h2.2`,
  })],
  VUC: [63, rigido({ L: 63, cabine: [16, 23], raio: 3.9, frente: [9.6], tras: [14], piso: 9.2, teto: 29 })],
  TRES_QUARTOS: [74, rigido({ L: 74, cabine: [16.5, 23.5], raio: 4, frente: [10], tras: [17], piso: 9.4, teto: 31 })],
  TOCO: [98, rigido({ L: 98, cabine: [20, 30], raio: 4.9, frente: [12.6], tras: [24], piso: 11.4, teto: 39 })],
  TRUCK: [116, rigido({ L: 116, cabine: [20.5, 31], raio: 5, frente: [12.8], tras: [18, 30.6], piso: 11.8, teto: 40 })],
  BITRUCK: [134, rigido({ L: 134, cabine: [20.5, 31], raio: 5, frente: [12.8, 31], tras: [19, 31.6], piso: 11.8, teto: 40 })],
  CARRETA: [178, articulado({ L: 178, tracao: [36], carretas: [{ de: 0, ate: 149, eixos: [14, 26.5, 39] }] })],
  CARRETA_LS: [186, articulado({ L: 186, tracao: [33, 45.6], carretas: [{ de: 0, ate: 157, eixos: [14, 26.5, 39] }] })],
  VANDERLEIA: [190, articulado({ L: 190, tracao: [33, 45.6], carretas: [{ de: 0, ate: 161, eixos: [12, 36, 60] }] })],
  BITREM: [202, articulado({ L: 202, tracao: [33, 45.6], carretas: [{ de: 90, ate: 173, eixos: [96, 108.6] }, { de: 0, ate: 85, eixos: [12, 24.6] }] })],
  RODOTREM: [256, articulado({ L: 256, tracao: [33, 45.6], carretas: [{ de: 122, ate: 227, eixos: [133, 145.6] }, { de: 0, ate: 112, eixos: [12, 24.6, 78, 90.6] }] })],
}

const COMUM: Modelo = { tipo: 'TRES_QUARTOS', carroceria: 'BAU' }

/** Tipo ou carroceria que a API passou a ter e o app ainda não desenha viram um caminhão comum. */
export function desenhoDoVeiculo({ tipo, carroceria }: Modelo): Desenho {
  const [largura, monta] = FROTA[tipo] ?? FROTA[COMUM.tipo]
  return { largura, formas: monta(carroceria in CARROCERIA ? carroceria : COMUM.carroceria) }
}

/** O veículo cadastrado. O do frete de pessoa física pode ter só o tamanho, sem tipo nem carroceria. */
export const modeloDe = (v: Pick<VeiculoResumo, 'categoria' | 'tipo' | 'carroceria'>): Modelo =>
  ({ tipo: v.tipo ?? (v.categoria === 'CAMINHAO' ? COMUM.tipo : v.categoria), carroceria: v.carroceria ?? COMUM.carroceria })

/** O veículo a desenhar num frete: o que vai levar; antes do aceite, o que quem publicou pediu. */
export function veiculoDoFrete(f: Pick<Frete, 'veiculo' | 'categoriaVeiculo' | 'veiculosAceitos' | 'carroceriasAceitas'>): Modelo {
  if (f.veiculo) return modeloDe(f.veiculo)
  if (f.veiculosAceitos.length) return { tipo: f.veiculosAceitos[0], carroceria: f.carroceriasAceitas[0] ?? COMUM.carroceria }
  return modeloDe({ categoria: f.categoriaVeiculo ?? 'CAMINHAO', tipo: null, carroceria: f.carroceriasAceitas[0] ?? null })
}

export function nomeDoVeiculo({ tipo, carroceria }: Modelo) {
  if (tipo === 'UTILITARIO' || tipo === 'VAN') return CATEGORIAS[tipo].nome
  return [nomeDoTipo(tipo), nomeDaCarroceria(carroceria).toLowerCase()].filter(Boolean).join(', ')
}

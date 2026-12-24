import { CHAO, aCada, caixa, disco, grupo, linha, n, type Forma } from './traco.ts'

/** O que a carroceria precisa saber: de x0 (traseira) a x1 (dianteira), o piso, o teto do baú e o último eixo de trás. */
export interface Vao { x0: number; x1: number; piso: number; teto: number; eixo: number }

const palete = (x: number, piso: number, w = 11, h = 12): Forma[] => [
  caixa('d-carga', x, piso - h - 1.4, w, h, 0.5),
  linha('d-linha', `M${x} ${piso - 1.4 - h / 2}h${w}M${x + w / 2} ${piso - 1.4 - h}v${h}`),
  linha('d-chassi', `M${x} ${piso - 1.4}h${w}v1.4h-1.6v-.7h${-(w - 3.2)}v.7h-1.6Z`),
]
const bobina = (x: number, piso: number, r = 7): Forma[] => [disco('d-carga', x, piso - r, r), disco('d-miolo', x, piso - r, r * 0.34)]
const carro = (x: number, y: number): Forma[] => [
  linha('d-carga', `M${x} ${y - 3}Q${x} ${y - 7} ${x + 4} ${y - 7.6}L${x + 9} ${y - 8.2}Q${x + 13} ${y - 12.6} ${x + 17} ${y - 12.8}H${x + 24}Q${x + 28} ${y - 12.6} ${x + 32} ${y - 8.2}L${x + 36} ${y - 7.4}Q${x + 39} ${y - 6.8} ${x + 39} ${y - 4}V${y - 2.2}H${x}Z`),
  linha('d-vidro', `M${x + 11.6} ${y - 8.4}Q${x + 14.4} ${y - 11.4} ${x + 17.4} ${y - 11.4}H${x + 23.6}Q${x + 26.6} ${y - 11.4} ${x + 29.4} ${y - 8.4}Z`),
  disco('d-pneu', x + 8.4, y - 2.8, 2.8), disco('d-pneu', x + 30.6, y - 2.8, 2.8),
]
/** Retroescavadeira simplificada: a carga típica da prancha. */
const maquina = (x: number, y: number): Forma[] => [
  linha('d-carga', `M${x + 6} ${y - 6}H${x + 36}L${x + 40} ${y - 11}H${x + 24}V${y - 21}H${x + 11}L${x + 8} ${y - 11}Z`),
  linha('d-vidro', `M${x + 13} ${y - 19}H${x + 22}V${y - 12}H${x + 11}Z`),
  linha('d-braco', `M${x + 38} ${y - 9}L${x + 50} ${y - 17}L${x + 56} ${y - 5}`),
  linha('d-carga', `M${x + 52} ${y - 6}H${x + 60}L${x + 57} ${y}H${x + 52}Z`),
  disco('d-pneu', x + 12, y - 5.4, 5.4), disco('d-aro', x + 12, y - 5.4, 2.6), disco('d-pneu', x + 34, y - 4, 4), disco('d-aro', x + 34, y - 4, 1.9),
]

const CARRO = 39

/** Fechadas e altas: levam teto, faixa refletiva e defletor na cabine. */
export const ALTAS = ['BAU', 'BAU_FRIGORIFICO', 'SIDER']

export const CARROCERIA: Record<string, (v: Vao) => Forma[]> = {
  BAU: ({ x0, x1, piso, teto }) => [
    caixa('d-bau', x0, teto, x1 - x0, piso - teto, 0.8),
    ...aCada(x0, x1, 12, (x) => [linha('d-linha', `M${n(x)} ${teto + 2}V${piso - 2.4}`)]),
    linha('d-friso', `M${x0 + 0.4} ${teto + 1.8}H${x1 - 0.4}`),
  ],
  BAU_FRIGORIFICO: ({ x0, x1, piso, teto }) => [
    caixa('d-chassi', x1 - 0.4, teto + 2, 4, 10, 1),
    caixa('d-bau', x0, teto, x1 - x0, piso - teto, 2),
    linha('d-linha', [0.24, 0.42, 0.6].map((k) => `M${x0 + 1} ${teto + (piso - teto) * k}H${x1 - 1}`).join('')),
    linha('d-friso', `M${x1 - 3} ${teto + 2}V${piso - 2}`),
  ],
  // A lona corre para a traseira e mostra os paletes: é o que a estrada usa para "carregando" e "descarregado".
  SIDER: ({ x0, x1, piso, teto }) => [
    caixa('d-vao', x0, teto, x1 - x0, piso - teto, 0.8),
    grupo('d-mercadoria', Array.from({ length: Math.floor((x1 - x0 - 6) / 12.4) }, (_, i) => palete(n(x0 + 4 + i * 12.4), piso)).flat()),
    grupo('d-cortina', [
      caixa('d-bau', x0 + 1.6, teto + 1.6, x1 - x0 - 3.2, piso - teto - 1.6),
      ...aCada(x0, x1, 7.3, (x) => [linha('d-linha', `M${n(x)} ${teto + 2.4}V${piso - 4.6}`), caixa('d-ilhos', x - 0.5, piso - 4.8, 1, 2.6)]),
    ]),
    caixa('d-bau', x0, teto, 2.2, piso - teto, 0.6), caixa('d-bau', x1 - 2.2, teto, 2.2, piso - teto, 0.6), caixa('d-trilho', x0, teto, x1 - x0, 2, 0.6),
  ],
  CACAMBA: ({ x0, x1, piso }) => [
    linha('d-miolo', `M${x0 + 5} ${piso - 16}Q${(x0 + x1) / 2} ${piso - 25} ${x1 - 5} ${piso - 16}Z`),
    linha('d-bau', `M${x0 + 4} ${piso}L${x0} ${piso - 17}H${x1}V${piso}Z`),
    ...aCada(x0 + 4, x1, 10, (x) => [caixa('d-trilho', x - 0.7, piso - 15.6, 1.4, 15)]),
    caixa('d-trilho', x0 - 0.4, piso - 17.6, x1 - x0 + 0.8, 1.8, 0.6),
  ],
  GRADE_BAIXA: ({ x0, x1, piso }) => [
    grupo('d-mercadoria', aCada(x0 + 2, x1 - 2, 17, (x) => bobina(n(x), piso - 0.5))),
    caixa('d-chassi', x1 - 1.4, piso - 15, 1.4, 15), caixa('d-bau', x0, piso - 6, x1 - x0, 6),
    linha('d-linha', `M${x0} ${piso - 4}H${x1}M${x0} ${piso - 2}H${x1}`),
    ...aCada(x0, x1, 24, (x) => [caixa('d-chassi', x - 0.5, piso - 6.6, 1, 6.6)]),
  ],
  GRANELEIRO: ({ x0, x1, piso }) => [
    linha('d-lona', `M${x0} ${piso - 19}Q${x0 + 1} ${piso - 23} ${x0 + 6} ${piso - 23}H${x1 - 6}Q${x1 - 1} ${piso - 23} ${x1} ${piso - 19}Z`),
    caixa('d-bau', x0, piso - 19.4, x1 - x0, 19.4),
    linha('d-linha', [4, 8, 12, 16].map((k) => `M${x0} ${piso - k}H${x1}`).join('')),
    ...aCada(x0, x1, 14, (x) => [caixa('d-chassi', x - 0.5, piso - 20, 1, 20)]),
    caixa('d-chassi', x0, piso - 20, 1.2, 20), caixa('d-chassi', x1 - 1.2, piso - 20, 1.2, 20),
  ],
  // Só na carreta a prancha tem comprimento para rebaixar entre os eixos; no caminhão é uma plataforma reta.
  PRANCHA: ({ x0, x1, piso, eixo }) => {
    if (x1 - x0 <= 110) return [caixa('d-chassi', x0, piso - 1.4, x1 - x0, 3), caixa('d-chassi', x1 - 1.4, piso - 12, 1.4, 12)]
    const e = Math.min(eixo + 8, x1 - 40)
    const baixa = linha('d-chassi', `M${x1} ${piso - 1}H${x1 - 26}L${x1 - 33} ${CHAO - 11}H${e + 6}L${e} ${piso - 1}H${x0 + 4}L${x0} ${piso + 1}V${piso + 3}H${e + 2}L${e + 7} ${CHAO - 7.4}H${x1 - 31}L${x1 - 24} ${piso + 3}H${x1}Z`)
    return [baixa, linha('d-chassi', `M${x0 + 3} ${piso - 1}L${x0 - 1} ${piso - 17}h1.8L${x0 + 6} ${piso - 1}Z`), grupo('d-mercadoria', maquina(e + 11, CHAO - 11))]
  },
  TANQUE: ({ x0, x1, piso }) => [
    ...aCada(x0 + 4, x1 - 4, 26, (x) => [caixa('d-chassi', x - 2.4, piso - 26.6, 4.8, 2.8, 0.8)]),
    caixa('d-bau', x0, piso - 24.4, x1 - x0, 24, 9.5),
    ...aCada(x0 + 3, x1 - 3, 26, (x) => [linha('d-linha', `M${n(x + 9)} ${piso - 24}V${piso - 1}`)]),
    linha('d-friso', `M${x0 + 6} ${piso - 14}H${x1 - 6}`), linha('d-chassi', `M${x0 + 6} ${piso - 1.4}H${x1 - 6}V${piso}H${x0 + 6}Z`),
  ],
  CEGONHA: ({ x0, x1, piso }) => {
    const vagas = Math.max(1, Math.floor((x1 - x0) / 46))
    const s = (x1 - x0) / vagas
    const carros = Array.from({ length: vagas }, (_, i) => n(x0 + s * i + (s - CARRO) / 2)).flatMap((x) => [...carro(x, piso - 0.6), ...carro(x, piso - 17)])
    const colunas = Array.from({ length: vagas + 1 }, (_, i) => caixa('d-chassi', Math.min(Math.max(x0 + s * i - 0.7, x0), x1 - 1.4), piso - 30, 1.4, 30))
    return [caixa('d-chassi', x0, piso - 17.4, x1 - x0, 1.6), grupo('d-mercadoria', carros), caixa('d-chassi', x0, piso - 1, x1 - x0, 1.6), ...colunas]
  },
}

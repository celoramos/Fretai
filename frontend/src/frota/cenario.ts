import type { TipoCarga } from '../api/tipos'
import { caixa, disco, linha, n, type Forma } from './traco.ts'
import type { Desenho } from './veiculos.ts'

export type Lugar = 'doca' | 'casa'
export type Guia = 'CNH' | 'CRLV' | 'ROSTO' | 'CANHOTO'

/** Onde a carga sai e chega, na mesma escala dos veículos, com 8 m de altura. */
export const ALTURA_DO_LUGAR = 80

const portao = (x: number): Forma[] => [
  caixa('d-portao', x, 44, 34, 24), linha('d-linha', `M${x} 48h34M${x} 52h34M${x} 56h34M${x} 60h34M${x} 64h34`), caixa('d-chassi', x + 1, 68, 3, 5), caixa('d-chassi', x + 30, 68, 3, 5),
]
const LUGARES: Record<Lugar, Desenho> = {
  doca: { largura: 124, formas: [
    linha('d-parede', 'M0 80V17L62 5L124 17V80Z'), linha('d-chassi', 'M-1.6 18.4V15.4L62 3L125.6 15.4V18.4L62 6.2Z'),
    linha('d-linha', Array.from({ length: 14 }, (_, i) => `M${8 + i * 8} ${n(23 - Math.min(i + 1, 14 - i) * 0.9)}V30`).join('')), caixa('d-vidraca', 8, 32, 108, 5),
    ...portao(16), ...portao(70), linha('d-base', 'M10 68H110V80H10Z'), linha('d-linha', 'M10 68H110'),
  ] },
  casa: { largura: 100, formas: [
    linha('d-parede', 'M8 80V34H92V80Z'), linha('d-chassi', 'M2 36L22 14H78L98 36Z'), linha('d-linha', 'M14.4 28H85.6M8.6 32H91.4M20 21H80'),
    caixa('d-portao', 18, 42, 18, 15), linha('d-linha', 'M27 42V57M18 49.5H36'), caixa('d-portao', 46, 48, 14, 32), disco('d-chassi', 57, 65, 0.9),
    caixa('d-portao', 66, 42, 18, 15), linha('d-linha', 'M75 42V57M66 49.5H84'), linha('d-base', 'M42 78H64V80H42Z'), caixa('d-chassi', 68, 8, 7, 9),
  ] },
}
export const desenhoDoLugar = (l: Lugar) => LUGARES[l]

/** Uma pessoa de 1,75 m ao lado do veículo: dá a escala a quem não sabe o que é um 3/4. */
export const PESSOA: Desenho = { largura: 9, formas: [
  disco('d-pessoa', 4.5, 30.4, 2.1), linha('d-pessoa', 'M4.5 33.2Q7.4 33.2 7.4 36V40.4H6.6V46H4.9V41H4.1V46H2.4V40.4H1.6V36Q1.6 33.2 4.5 33.2Z'),
] }

const papelao = (x: number, y: number, w: number, h: number): Forma[] => [
  caixa('d-bau', x, y, w, h, 0.8), caixa('d-trilho', x + w / 2 - 1.6, y, 3.2, h * 0.36), linha('d-linha', `M${x} ${y + h * 0.18}H${x + w}`),
]
/** O que a pessoa física vai levar (enum TipoCarga), num quadro de 64 por 48. */
const CARGAS: Record<TipoCarga, Forma[]> = {
  MUDANCA: [
    linha('d-cabine', 'M4 46V32Q4 28 8 28Q12 28 12 32V36H32V32Q32 28 36 28Q40 28 40 32V46H36V43H8V46Z'), linha('d-bau', 'M12 36V26Q12 22 16 22H28Q32 22 32 26V36Z'),
    linha('d-linha', 'M22 22V36'), linha('d-braco', 'M50 45.4V15M46 45.8H54'), linha('d-bau', 'M44.6 17L47 6H53L55.4 17Z'),
  ],
  MOVEIS: [
    caixa('d-bau', 8, 4, 21, 41, 2), linha('d-linha', 'M8 18H29'), caixa('d-chassi', 11, 10, 1.6, 6, 0.6), caixa('d-chassi', 11, 21, 1.6, 9, 0.6), caixa('d-chassi', 10, 45, 3, 1.4), caixa('d-chassi', 24, 45, 3, 1.4),
    caixa('d-cabine', 34, 22, 23, 23, 1.4), caixa('d-vidro', 38, 31, 15, 9, 1), linha('d-vinco', 'M38 27.4H53'), linha('d-chassi', 'M36 20.4H42V22H36ZM48 20.4H54V22H48Z'), caixa('d-chassi', 36, 45, 3, 1.4), caixa('d-chassi', 52, 45, 3, 1.4),
  ],
  CAIXAS: [...papelao(8, 26, 23, 20), ...papelao(33, 28, 22, 18), ...papelao(19, 8, 20, 18)],
  OBRA: [
    ...[0, 1, 2].flatMap((i) => [caixa('d-bau', 5 + (i % 2) * 2, 38.4 - i * 7.6, 27, 7.4, 3), linha('d-linha', `M${10 + (i % 2) * 2} ${n(42 - i * 7.6)}h17`)]),
    ...[0, 1, 2, 3].flatMap((i) => [caixa('d-cabine', 36 + (i % 2) * 2.6, 41.4 - i * 4.8, 10, 4.2, 0.5), caixa('d-cabine', 47 + (i % 2) * 2.6, 41.4 - i * 4.8, 10, 4.2, 0.5)]),
  ],
  OUTRO: [
    linha('d-bau', 'M7 46Q6 30 12 24Q14 12 25 14Q32 5 42 13Q53 14 53 28Q58 34 57 46Z'), linha('d-linha', 'M14 46Q13 36 17 28M50 46Q51 36 48 29'),
    linha('d-braco', 'M23 14.4Q26 30 24 46M42 13Q41 30 43 46M7 35Q32 31 57 35'), caixa('d-chassi', 21.6, 30.6, 5.4, 4.4, 0.8),
  ],
}
export const desenhoDaCarga = (c: TipoCarga) => CARGAS[c]

/** Um QR de mentira, só para dizer onde ele fica no documento: não guarda dado nenhum. */
function qr(x: number, y: number, s: number): Forma {
  let d = ''
  for (let i = 0; i < 49; i++) {
    const a = i % 7
    const b = Math.floor(i / 7)
    const canto = (a < 2 && b < 2) || (a > 4 && b < 2) || (a < 2 && b > 4)
    if ((a * 5 + b * 3 + a * b) % 4 < 2 || canto) d += `M${n(x + a * s)} ${n(y + b * s)}h${s}v${s}h${-s}Z`
  }
  return linha('d-qr', d)
}
/** O contorno do que tem de caber na foto, num visor de 120 por 90. */
const GUIAS: Record<Guia, Forma[]> = {
  CNH: [caixa('d-papel', 34, 8, 52, 74, 2), linha('d-dobra', 'M34 45H86'), caixa('d-retrato', 39, 16, 15, 20, 1), linha('d-texto', 'M58 18H81M58 24H81M58 30H74M39 52H81M39 58H81M39 64H70'), qr(68, 66, 1.8)],
  CRLV: [caixa('d-papel', 36, 6, 48, 78, 1.4), qr(66, 11, 2), linha('d-texto', 'M41 13H60M41 19H60M41 30H79M41 36H79M41 42H79M41 48H62M41 60H79M41 66H79M41 72H70')],
  ROSTO: [linha('d-papel', 'M60 12C74 12 81 23 80 37C79 52 71 62 60 62C49 62 41 52 40 37C39 23 46 12 60 12Z'), linha('d-ombros', 'M26 84Q30 69 48 65M94 84Q90 69 72 65'), linha('d-dobra', 'M42 37H78M60 14V60')],
  CANHOTO: [
    caixa('d-papel', 14, 22, 92, 46, 1.4), linha('d-dobra', 'M14 58H106'), linha('d-texto', 'M20 30H70M20 36H58M20 51H48M56 51H100M20 63H100'),
    linha('d-assinatura', 'M60 49C64 40 66 41 66 47C68 43 70 42 71 47C74 41 77 42 77 47C82 44 88 45 94 43'), caixa('d-retrato', 80, 27, 20, 10, 1),
  ],
}
export const desenhoDoGuia = (g: Guia): Forma[] => [
  caixa('d-visor', 0, 0, 120, 90, 5), ...GUIAS[g],
  linha('d-canto', 'M5 16V9Q5 5 9 5H16M104 5H111Q115 5 115 9V16M115 74V81Q115 85 111 85H104M16 85H9Q5 85 5 81V74'),
]

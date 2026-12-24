/*
 * O traço da frota: figuras em decímetros (10 = 1 m), com o chão em y=46 e a frente do veículo à direita. É dado
 * puro, sem React nem DOM, para dar para testar cada tipo e carroceria; quem desenha é components/Frota.tsx, e as
 * cores são as classes d-* de styles/frota.css. Aqui não entra cor.
 */
export type Forma =
  | { f: 'path'; c: string; d: string }
  | { f: 'rect'; c: string; x: number; y: number; w: number; h: number; q: number }
  | { f: 'circle'; c: string; x: number; y: number; r: number; tracejado?: string; traco?: number }
  | { f: 'g'; c: string; dentro: Forma[] }

/** A linha do chão. */
export const CHAO = 46

export const n = (v: number) => Number(v.toFixed(2))
export const linha = (c: string, d: string): Forma => ({ f: 'path', c, d: d.replace(/-?\d+\.\d{3,}/g, (m) => String(n(Number(m)))) })
/** Na ordem do SVG: x, y, largura, altura e o canto. */
export const caixa = (c: string, ...[x, y, w, h, q = 0]: [number, number, number, number, number?]): Forma => ({ f: 'rect', c, x: n(x), y: n(y), w: n(w), h: n(h), q })
export const disco = (c: string, x: number, y: number, r: number): Forma => ({ f: 'circle', c, x: n(x), y: n(y), r: n(r) })
export const grupo = (c: string, dentro: Forma[]): Forma => ({ f: 'g', c, dentro })

/** Repete um desenho a passos iguais entre x0 e x1, sem as pontas (costelas do baú, ilhoses da lona). */
export function aCada(x0: number, x1: number, passo: number, desenha: (x: number) => Forma[]): Forma[] {
  const partes = Math.max(1, Math.round((x1 - x0) / passo))
  const s = (x1 - x0) / partes
  return Array.from({ length: partes - 1 }, (_, i) => desenha(x0 + s * (i + 1))).flat()
}

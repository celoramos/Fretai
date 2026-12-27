import { fraseDaTaxa } from '../taxa'

/** Quanto a taxa do Fretaí soma ao Pix de quem contrata. Sem taxa, não aparece. */
export function LinhaDaTaxa({ valor, percentual, className }: { valor: number | null | undefined; percentual: number | null; className: string }) {
  const frase = fraseDaTaxa(valor, percentual)
  return frase && <p className={className}>{frase}</p>
}

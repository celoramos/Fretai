import type { ReactNode } from 'react'

/** O adiantamento em um toque: do comum no frete de lotação (70 e 80) ao de quem está começando com a empresa. */
const PARTES = [0, 30, 40, 50, 70, 80]

/** Quanto do valor sai na partida. Quem publica define no anúncio; quem propõe, na proposta. */
export function Adiantamento({ rotulo, percentual, mudar, ajuda }: { rotulo: string; percentual: number; mudar: (v: number) => void; ajuda: ReactNode }) {
  // Anúncio feito pela API pode trazer outro número: ele entra na lista para não sumir da tela.
  const opcoes = PARTES.includes(percentual) ? PARTES : [...PARTES, percentual].sort((a, b) => a - b)
  return (
    <fieldset className="campo adiantamento">
      <legend className="campo__rotulo">{rotulo}</legend>
      <div className="adiantamento__partes">
        {opcoes.map((v) => (
          <label key={v} className="escolha">
            <input type="radio" name="adiantamento" className="escolha__caixa" value={v} checked={v === percentual} onChange={() => mudar(v)} />
            {v}%
          </label>
        ))}
      </div>
      {ajuda && <p className="campo__ajuda campo__ajuda--numeros" aria-live="polite">{ajuda}</p>}
    </fieldset>
  )
}

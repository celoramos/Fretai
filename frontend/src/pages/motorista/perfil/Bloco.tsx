import type { ReactNode } from 'react'

/** Uma seção do perfil, com o título que o leitor de tela anuncia. */
export function Bloco({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section className="perfil-m__bloco" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      {children}
    </section>
  )
}

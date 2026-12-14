import type { ReactNode } from 'react'

/** Uma seção do formulário, com o título que o leitor de tela anuncia. */
export function Secao({ titulo, id, children }: { titulo: string; id: string; children: ReactNode }) {
  return (
    <section className="pedido__secao" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      {children}
    </section>
  )
}

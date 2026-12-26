/** Respostas no formato da API: JSON, e Problem Details nos erros. */

export const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })
export const problema = (status: number, title: string, detail: string) => json({ title, detail, status }, status)
export const rostoNecessario = () => json({ title: 'Rosto não conferido', detail: 'Para negociar fretes, seu rosto e sua CNH precisam estar conferidos. Envie ou acompanhe pelo Perfil.',
  status: 422, codigo: 'IDENTIDADE_NECESSARIA' }, 422)
export const pagina = <T,>(itens: T[]) => ({ content: itens, page: { size: 20, number: 0, totalElements: itens.length, totalPages: 1 } })
export const invalido = (erros: Record<string, string>) => json({ title: 'Confira os campos', detail: 'Confira os campos marcados.', status: 400, erros }, 400)

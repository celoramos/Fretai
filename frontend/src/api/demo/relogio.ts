/** O tempo da demonstração, em dias a partir de agora: -1 é ontem a esta hora. */
export const dia = (d: number) => new Date(Date.now() + d * 86_400_000)
export const iso = (d: number) => dia(d).toISOString()

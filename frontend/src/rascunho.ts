/** O canhoto pela metade, guardado no aparelho. Quem grava e apaga é rascunhoDaEntrega.ts; aqui fica a regra. */
export interface Rascunho {
  freteId: string
  /** Só volta para quem começou: o celular pode ser de mais de um motorista. */
  usuarioId: string
  nome: string
  foto: Blob | null
  assinatura: Blob | null
  salvoEm: number
}

const VALIDADE_MS = 3 * 24 * 3_600_000

/** A foto e a assinatura são dado de outra pessoa: não ficam esquecidas no aparelho. */
export const vencido = (r: Pick<Rascunho, 'salvoEm'>, agora: number) => agora - r.salvoEm > VALIDADE_MS

export const serveParaContinuar = (r: Rascunho | undefined, usuarioId: string, agora: number) =>
  r != null && r.usuarioId === usuarioId && !vencido(r, agora) && (r.foto != null || r.assinatura != null)

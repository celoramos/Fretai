import type { Pagamento, StatusFrete } from './api/tipos'
import { STATUS_FRETE } from './formato.ts'

/** O dinheiro já entrou no Fretaí e não voltou para quem pagou: é o que autoriza o motorista a carregar. */
export const pixGarantido = (p: Pick<Pagamento, 'status'> | null | undefined) =>
  p != null && (p.status === 'RETIDO' || p.status === 'ADIANTAMENTO_LIBERADO' || p.status === 'LIBERADO')

/**
 * A situação do frete para o motorista. O status sozinho não basta: "aceito" vale antes e depois do Pix, e
 * mandar para a coleta antes dele é mandar carregar sem garantia. Sem a cobrança (404 ou falha), a leitura é
 * a segura: esperando o Pix.
 */
export function situacaoParaMotorista(status: StatusFrete, pagamento: Pick<Pagamento, 'status' | 'saldoBloqueado'> | null | undefined): string {
  if (status === 'ACEITO') return pixGarantido(pagamento) ? 'Pix guardado, vá para a coleta' : 'Fechado, esperando o Pix'
  if (status === 'ENTREGUE' && pagamento?.saldoBloqueado) return 'Entrega contestada'
  if (status === 'ENTREGUE' && pagamento?.status === 'PENDENTE') return 'Entregue, falta o Pix'
  return STATUS_FRETE[status].motorista
}

/** Frete cancelado, dito para quem contratou: se pagou, onde está o dinheiro. */
export function pagamentoDoCancelado(pagamento: Pick<Pagamento, 'status'> | null | undefined): { titulo: string; texto: string } {
  if (pagamento?.status === 'ESTORNADO') return { titulo: 'O Pix voltou para você.', texto: 'O valor inteiro foi devolvido à conta que pagou.' }
  if (pixGarantido(pagamento)) return { titulo: 'O Pix está voltando para você.', texto: 'Quando a devolução terminar, a data aparece aqui.' }
  return { titulo: 'Cancelado sem pagamento.', texto: 'Nenhum Pix foi pago neste frete.' }
}

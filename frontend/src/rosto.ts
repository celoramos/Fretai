/*
 * Conferência do rosto do motorista. Sem import do cliente da API (ele lê o ambiente do Vite): o erro é
 * reconhecido pelo formato, e assim isto roda também nos testes do Node.
 */
import type { StatusIdentidade } from './api/tipos'

const TEXTOS: Record<StatusIdentidade, string> = {
  APROVADA: 'Rosto conferido',
  EM_REVISAO: 'Em revisão',
  RECUSADA: 'Recusado',
  NENHUMA: 'Rosto não conferido',
}

export function textoSituacao(status: StatusIdentidade): string {
  return TEXTOS[status]
}

/** A API recusou a negociação porque o motorista ainda não conferiu o rosto (422, codigo IDENTIDADE_NECESSARIA). */
export function ehIdentidadeNecessaria(falha: unknown): boolean {
  if (!(falha instanceof Error) || !('problema' in falha)) return false
  const problema = (falha as { problema?: { codigo?: string } }).problema
  return problema?.codigo === 'IDENTIDADE_NECESSARIA'
}

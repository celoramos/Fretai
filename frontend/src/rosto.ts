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

/** O nome do erro do navegador vira o que o motorista pode fazer. */
export function mensagemErroCamera(nome: string): string {
  switch (nome) {
    case 'NotAllowedError':
      return 'Libere a câmera nas configurações do navegador para tirar a selfie.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Este aparelho não tem câmera frontal disponível. Use outro celular.'
    case 'NotSupportedError':
    case 'SecurityError':
      return 'O navegador só abre a câmera no endereço seguro do Fretaí (https). Abra o app por ele.'
    default:
      return 'Não deu para abrir a câmera. Tente de novo.'
  }
}

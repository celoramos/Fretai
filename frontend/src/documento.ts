import { api } from './api/cliente'
import type { LinkDocumento } from './api/tipos'

/** Os tipos que a API aceita. "validade" = vence, e o admin confere a data ao verificar (vencido bloqueia a negociação). */
export const TIPOS_COFRE = [
  { valor: 'CNH', rotulo: 'CNH', validade: true },
  { valor: 'CRLV', rotulo: 'CRLV', validade: true },
  { valor: 'RNTRC', rotulo: 'RNTRC', validade: true },
  { valor: 'APOLICE_RCTRC', rotulo: 'Apólice RCTR-C', validade: true },
  { valor: 'APOLICE_RCDC', rotulo: 'Apólice RC-DC', validade: true },
  { valor: 'APOLICE_RCV', rotulo: 'Apólice RC-V', validade: true },
  { valor: 'COMPROVANTE', rotulo: 'Outro comprovante', validade: false },
] as const

/** Na tela do frete, só os três de sempre: o resto mora no cofre do perfil. */
export const TIPOS_DOCUMENTO = TIPOS_COFRE.filter((t) => t.valor === 'CNH' || t.valor === 'CRLV' || t.valor === 'COMPROVANTE')

export const rotuloDocumento = (t: string) => TIPOS_COFRE.find((x) => x.valor === t)?.rotulo ?? t
export const temValidade = (t: string) => TIPOS_COFRE.find((x) => x.valor === t)?.validade ?? false

/**
 * Abre um documento em aba nova. Cada chamada pede um link novo à API, que vence em minutos e fica
 * registrado como acesso. A aba abre já no clique: navegador bloqueia janela aberta depois de uma
 * espera de rede (platform fact). Se a API recusar, a aba vazia fecha e o erro sobe para a tela.
 */
export async function abrirDocumento(id: string) {
  await abrirLinkTemporario(`/api/documentos/${id}/link`)
}

/**
 * Pede um link que expira (POST, porque cada pedido vira um registro de acesso) e abre numa aba nova.
 * Platform fact: a aba abre no clique, antes do await; depois dele o navegador trataria como pop-up e bloquearia.
 */
export async function abrirLinkTemporario(caminho: string) {
  const janela = window.open('', '_blank')
  try {
    const link = await api<LinkDocumento>('POST', caminho)
    if (janela) janela.location.href = link.url
    else window.location.assign(link.url)
  } catch (falha) {
    janela?.close()
    throw falha
  }
}

const kb = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const mb = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
/** Tamanho do arquivo como o admin pensa nele: "48 KB", "2,3 MB". */
export const tamanhoArquivo = (bytes: number) =>
  bytes < 1024 * 1024 ? `${kb.format(Math.max(1, bytes / 1024))}\u00a0KB` : `${mb.format(bytes / (1024 * 1024))}\u00a0MB`

/** Formato pelo tipo do arquivo, que a API confere pelos primeiros bytes. */
export const formatoArquivo = (contentType: string) =>
  contentType === 'application/pdf' ? 'PDF' : contentType === 'image/png' ? 'PNG' : contentType === 'image/jpeg' ? 'JPEG' : contentType

import { api } from '../../api/cliente'
import type { Frete, Pagamento, Pagina } from '../../api/tipos'

export interface FretesDaEmpresa {
  fretes: Frete[]
  /** Aceitos com a cobrança por gerar ou por pagar. */
  semPix: Set<string>
}

export async function carregarFretes(empresaId: string | null | undefined): Promise<FretesDaEmpresa> {
  const pagina = await api<Pagina<Frete>>('GET', `/api/fretes/empresa/${empresaId}?size=100&sort=criadoEm,desc`)
  // Frete aceito pode estar esperando o Pix da empresa: só para esses a cobrança é consultada.
  const aceitos = pagina.content.filter((f) => f.status === 'ACEITO')
  const cobrancas = await Promise.all(aceitos.map((f) => api<Pagamento>('GET', `/api/fretes/${f.id}/pagamento`).catch(() => null)))
  const semPix = new Set(aceitos.filter((_, i) => !cobrancas[i] || cobrancas[i]?.status === 'PENDENTE').map((f) => f.id))
  return { fretes: pagina.content, semPix }
}

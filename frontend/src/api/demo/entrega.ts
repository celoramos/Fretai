/** Canhoto, fotos da carga, contato, Pix e avaliações dos fretes de exemplo. */
import type { Avaliacao, Canhoto, Endereco, FotoCarga, Frete } from '../tipos'
import { json, problema } from './resposta.ts'
import { M1, M2, M3, U_CLIENTE, anhangabau, iso, joinville, pagamentos, santos } from './semente.ts'

// ---------- canhoto ----------

/** Imagens de exemplo desenhadas aqui mesmo, para a empresa ver como o canhoto aparece. */
export const svg = (corpo: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">${corpo}</svg>`)}`
export const FOTO_EXEMPLO = svg('<rect width="400" height="300" fill="#C9C4B8"/><rect x="60" y="90" width="280" height="150" fill="#9C8F78"/><text x="200" y="60" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#2A2F38">Foto da entrega (exemplo)</text>')
export const ASSINATURA_EXEMPLO = svg('<rect width="400" height="300" fill="#fff"/><path d="M40 190 C80 120 110 230 150 160 S210 120 230 190 S300 150 360 170" fill="none" stroke="#1C1F24" stroke-width="5" stroke-linecap="round"/>')

/** Fotos que o cliente mandou com o pedido; o motorista vê antes de aceitar. */
export const fotoCarga = (texto: string) => svg(`<rect width="400" height="300" fill="#D8D2C4"/><rect x="70" y="80" width="120" height="150" fill="#A89B82"/><rect x="210" y="120" width="120" height="110" fill="#8E826B"/><text x="200" y="50" font-family="sans-serif" font-size="20" text-anchor="middle" fill="#2A2F38">${texto}</text>`)
export const fotosCarga: Record<string, FotoCarga[]> = {
  f12: [{ id: 'fc1', url: fotoCarga('Geladeira e fogão (exemplo)') }, { id: 'fc2', url: fotoCarga('Sofá e caixas (exemplo)') }],
  f15: [{ id: 'fc3', url: fotoCarga('Caixas de livros (exemplo)') }],
}

/** Telefones de quem está nos fretes de exemplo, para o contato depois do aceite. */
export const telefones: Record<string, string> = { [M1]: '19998765432', [M2]: '11987654321', [M3]: '19991234567', [U_CLIENTE]: '19988776655' }

/** Como na API: quem não participa do frete vê só bairro, cidade e UF, e não vê quem recebe. */
export function publico(f: Frete): Frete {
  const so = (e: Endereco): Endereco => ({ cep: null, logradouro: null, numero: null, complemento: null, bairro: e.bairro, cidade: e.cidade,
    uf: e.uf, pontoReferencia: null, enderecoCompleto: null, latitude: null, longitude: null })
  return { ...f, coleta: so(f.coleta), entrega: so(f.entrega), nomeDestinatario: null, telefoneDestinatario: null }
}
export const paraQuem = (f: Frete, token: string) => (token === 'demo-motorista' && f.motorista?.id !== M1 ? publico(f) : f)

/** Na demonstração o Pix confirma sozinho na terceira consulta, como se o banco tivesse respondido. */
export const consultasPix: Record<string, number> = {}

/** Código que o recebedor recebe por mensagem. Na demonstração ele é fixo, e a página pública diz qual é. */
export const CODIGO_CONTESTACAO_DEMO = 'ENTREGA8'
export const codigos: Record<string, string> = { [CODIGO_CONTESTACAO_DEMO]: 'f8' }
export const canhotos: Record<string, Canhoto> = {
  f8: {
    id: 'c-f8', freteId: 'f8', nomeRecebedor: 'Carlos Mendes', latitude: santos.latitude + 0.001, longitude: santos.longitude,
    distanciaDestinoKm: 0.11, localConferido: true, registradoEm: iso(-0.2), contestacaoAte: iso(0.8), contestado: false,
    motivoContestacao: null, resolucao: null, fotoUrl: FOTO_EXEMPLO, assinaturaUrl: ASSINATURA_EXEMPLO,
  },
  f11: {
    id: 'c-f11', freteId: 'f11', nomeRecebedor: 'Paulo Henrique Dias', latitude: joinville.latitude + 0.0005, longitude: joinville.longitude,
    distanciaDestinoKm: 0.06, localConferido: true, registradoEm: iso(-1.2), contestacaoAte: iso(-0.2), contestado: true,
    motivoContestacao: 'Duas caixas chegaram amassadas e a quantidade não bate com a nota.', resolucao: null,
    fotoUrl: FOTO_EXEMPLO, assinaturaUrl: ASSINATURA_EXEMPLO,
  },
  f14: {
    id: 'c-f14', freteId: 'f14', nomeRecebedor: 'Lúcia Andrade', latitude: anhangabau.latitude + 0.0004, longitude: anhangabau.longitude,
    distanciaDestinoKm: 0.04, localConferido: true, registradoEm: iso(-0.3), contestacaoAte: iso(0.7), contestado: false,
    motivoContestacao: null, resolucao: null, fotoUrl: FOTO_EXEMPLO, assinaturaUrl: ASSINATURA_EXEMPLO,
  },
}

export function contestar(c: Canhoto, motivo: string): Response | null {
  if (new Date(c.contestacaoAte).getTime() < Date.now()) return problema(422, 'Fora do prazo', 'O prazo para contestar esta entrega terminou.')
  if (c.contestado) return problema(422, 'Já contestada', 'Esta entrega já foi contestada.')
  if (!motivo.trim()) return json({ title: 'Confira os campos', detail: 'Conte o que houve com a entrega.', status: 400, erros: { motivo: 'Conte o que houve com a entrega.' } }, 400)
  Object.assign(c, { contestado: true, motivoContestacao: motivo.trim() })
  const pg = pagamentos.find((x) => x.freteId === c.freteId)
  if (pg) pg.saldoBloqueado = true
  return null
}

// ---------- avaliações ----------

export const avaliacoes: Avaliacao[] = [
  { id: 'av1', freteId: 'f17', lado: 'CONTRATANTE', avaliadoTipo: 'MOTORISTA', avaliadoId: M3, nota: 5, comentario: null, criadaEm: iso(-13) },
]

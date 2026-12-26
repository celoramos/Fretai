/** Fretes: busca, listas por contratante, publicar, pedir, contestar e a conferência do rosto na saída. */
import type { Frete } from '../../tipos'
import { TENTATIVAS_SAIDA, rostoConferido, saidaDe } from '../cadastros'
import { canhotos, contestar, publico } from '../entrega'
import { errosDaPublicacao, errosDoPedido, pedir, previaDoFrete, publicar } from '../regras'
import { invalido, json, pagina, problema, rostoNecessario } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { M1, U_CLIENTE, distanciaDaBase, ev, eventos, fretes, iso, pagamentos } from '../semente'

type Saida = ReturnType<typeof saidaDe>

function situacaoDaSaida(f: Frete, saida: Saida) {
  return json({ exigida: f.exigirRostoNaSaida, conferida: saida.conferida, falhou: saida.falhou,
    tentativasRestantes: Math.max(0, TENTATIVAS_SAIDA - saida.tentativas) })
}

function selfieDaSaida(f: Frete, saida: Saida, { token }: Autenticado) {
  if (token !== 'demo-motorista' || f.motorista?.id !== M1) return problema(403, 'Você não tem acesso a isso', 'Só o motorista do frete tira a selfie da saída.')
  if (!f.exigirRostoNaSaida) return problema(422, 'Sem conferência', 'Este frete não pede a conferência do rosto na saída.')
  if (!rostoConferido(M1)) return rostoNecessario()
  if (saida.tentativas >= TENTATIVAS_SAIDA) {
    return problema(422, 'Tentativas esgotadas', 'Já foram 3 tentativas. Espere alguns minutos ou peça para o contratante liberar a saída.')
  }
  saida.tentativas += 1
  // A demonstração reprova a primeira selfie e aprova a segunda, para as duas telas aparecerem.
  const aprovada = saida.tentativas >= 2
  if (aprovada) saida.conferida = true
  else saida.falhou = true
  return json({ aprovada, falhaTecnica: false, tentativasRestantes: Math.max(0, TENTATIVAS_SAIDA - saida.tentativas) })
}

function liberarSaida(f: Frete, saida: Saida, { token }: Autenticado) {
  if (token === 'demo-motorista' || token === 'demo-admin') return problema(403, 'Você não tem acesso a isso', 'Só quem contratou o frete libera a saída.')
  if (!f.exigirRostoNaSaida) return problema(422, 'Sem conferência', 'Este frete não pede a conferência do rosto na saída.')
  if (f.status !== 'ACEITO') return problema(409, 'Não dá para fazer isso agora', 'Para iniciar o transporte, o frete deve estar aceito por um motorista.')
  if (!saida.falhou) return problema(422, 'Nada a liberar', 'Só dá para liberar a saída depois de uma conferência do rosto que falhou.')
  ;(eventos[f.id] ??= []).push({ ...ev(f.status, 'EM_TRANSITO', token === 'demo-cliente' ? 'CLIENTE' : 'EMPRESA', 0), observacao: 'Saída liberada pelo contratante, sem conferência facial.' })
  f.status = 'EM_TRANSITO'
  const pg = pagamentos.find((x) => x.freteId === f.id)
  if (pg?.status === 'RETIDO') { pg.status = 'ADIANTAMENTO_LIBERADO'; pg.adiantamentoLiberadoEm = iso(0) }
  return json(f)
}

export const rotasDeFretes: Rota<Autenticado>[] = [
  {
    metodo: 'GET', caminho: '/api/fretes/busca',
    responder: ({ url }) => {
      const raio = Number(url.searchParams.get('raioKm') ?? 100)
      const achados = fretes
        .filter((f) => (f.status === 'PUBLICADO' || f.status === 'PROPOSTA_ENVIADA') && distanciaDaBase[f.id] !== undefined)
        .map((f) => ({ distanciaOrigemKm: distanciaDaBase[f.id], frete: publico(f) }))
        .filter((a) => a.distanciaOrigemKm <= raio)
        .sort((a, z) => a.distanciaOrigemKm - z.distanciaOrigemKm)
      return json(pagina(achados))
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/fretes\/empresa\/([^/]+)$/,
    responder: ({ b }) => {
      const erros = errosDaPublicacao(b)
      if (Object.keys(erros).length) return json({ title: 'Confira os campos', detail: 'Confira os campos marcados.', status: 400, erros }, 400)
      // A API também recusa quem deve estadia. Aqui não: f8 já nasce devendo, e a publicação não teria como ser vista.
      return json(publicar(b), 201)
    },
  },
  { metodo: 'GET', caminho: /^\/api\/fretes\/empresa\/([^/]+)\/previa$/, responder: ({ url }) => json(previaDoFrete(url.searchParams)) },
  {
    metodo: 'GET', caminho: /^\/api\/fretes\/empresa\/([^/]+)$/,
    responder: (_c, m) => {
      return json(pagina(fretes.filter((f) => f.empresa?.id === m[1]).sort((a, z) => z.criadoEm.localeCompare(a.criadoEm))))
    },
  },
  {
    metodo: 'GET', caminho: /^\/api\/fretes\/cliente\/([^/]+)$/,
    responder: ({ token }, m) => {
      if (token !== 'demo-admin' && !(token === 'demo-cliente' && m[1] === U_CLIENTE)) return problema(403, 'Você não tem acesso a isso', 'Você não tem permissão para esta ação.')
      return json(pagina(fretes.filter((f) => f.cliente?.id === m[1]).sort((a, z) => z.criadoEm.localeCompare(a.criadoEm))))
    },
  },
  {
    metodo: 'POST', caminho: '/api/fretes',
    responder: ({ b, token }) => {
      if (token !== 'demo-cliente' || b.clienteId !== U_CLIENTE) return problema(403, 'Você não tem acesso a isso', 'Você não tem permissão para esta ação.')
      const erros = errosDoPedido(b)
      if (Object.keys(erros).length) return invalido(erros)
      return json(pedir(b), 201)
    },
  },
  {
    metodo: 'POST', caminho: /^\/api\/fretes\/([^/]+)\/canhoto\/contestacao$/,
    responder: ({ b }, m) => {
      const c = canhotos[m[1]]
      if (!c) return problema(404, 'Sem canhoto', 'Este frete ainda não tem canhoto.')
      return contestar(c, String(b.motivo ?? '')) ?? json(c)
    },
  },
  {
    caminho: /^\/api\/fretes\/([^/]+)\/(conferencia-facial|saida\/liberacao)$/,
    responder: (c, m) => {
      const f = fretes.find((x) => x.id === m[1])
      if (!f) return problema(404, 'Frete não encontrado', 'Esse frete não existe ou foi removido.')
      const saida = saidaDe(f.id)
      if (m[2] === 'conferencia-facial' && c.metodo === 'GET') return situacaoDaSaida(f, saida)
      if (m[2] === 'conferencia-facial' && c.metodo === 'POST') return selfieDaSaida(f, saida, c)
      if (m[2] === 'saida/liberacao' && c.metodo === 'POST') return liberarSaida(f, saida, c)
      return null
    },
  },
]

/** CEP e a própria conta: quem sou eu e confirmar o e-mail. As primeiras rotas depois do login. */
import { clienteDemo, motoristaDemo } from '../cadastros'
import { contaLogada, papelDo } from '../contas'
import { REGIOES } from '../regras'
import { json, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { E1, M1, U_ADMIN, U_CLIENTE, U_EMPRESA } from '../semente'

/** Pedir, publicar, propor e aceitar esperam o e-mail confirmado, como na API. */
const PEDE_EMAIL = /^\/api\/(fretes|fretes\/empresa\/[^/]+|fretes\/[^/]+\/(propostas|aceite)|propostas\/[^/]+\/aceite)$/

export const rotasDaConta: Rota<Autenticado>[] = [
  {
    metodo: 'POST', caminho: PEDE_EMAIL,
    quando: ({ token }) => contaLogada(papelDo(token))?.conta.faltaConfirmar === true,
    responder: () => problema(422, 'Confirme o seu e-mail', 'Abra o link que mandamos para o seu e-mail e tente de novo.'),
  },
  {
    metodo: 'POST', caminho: '/api/auth/email/link',
    responder: ({ token }) => (contaLogada(papelDo(token))?.conta.faltaConfirmar
      ? new Response(null, { status: 204 })
      : problema(409, 'Não dá para fazer isso agora', 'O seu e-mail já está confirmado.')),
  },
  {
    metodo: 'GET', caminho: (p) => p.startsWith('/api/enderecos/cep/'),
    responder: ({ p }) => {
      const cep = decodeURIComponent(p.slice('/api/enderecos/cep/'.length))
      if (!/^\d{5}-?\d{3}$/.test(cep)) return problema(400, 'Não entendemos o pedido', 'CEP inválido. Deve conter 8 dígitos numéricos.')
      if (/^9{5}/.test(cep)) return problema(422, 'Não deu para continuar', 'CEP não encontrado.')
      const [, cidade, uf] = REGIOES.find(([r]) => r.test(cep)) ?? REGIOES[0]
      return json({ cep, logradouro: null, bairro: 'Centro', cidade, uf })
    },
  },
  {
    metodo: 'GET', caminho: '/api/auth/eu',
    responder: ({ token }) => {
      const papel = papelDo(token)
      const id = { MOTORISTA: M1, EMPRESA: U_EMPRESA, CLIENTE: U_CLIENTE, ADMIN: U_ADMIN }[papel]
      const nome = { MOTORISTA: motoristaDemo.nome, EMPRESA: 'Rafael Moreira', CLIENTE: clienteDemo.nome, ADMIN: 'Equipe Fretaí' }[papel]
      const logada = contaLogada(papel)
      return json({ id, papel, empresaId: papel === 'EMPRESA' ? E1 : null, nome, email: logada?.email ?? '',
        temSenha: logada?.conta.senha != null, emailConfirmado: !logada?.conta.faltaConfirmar })
    },
  },
]

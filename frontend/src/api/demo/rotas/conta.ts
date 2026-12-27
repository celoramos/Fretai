/** CEP e a própria conta: quem sou eu, confirmar o e-mail e fechar a conta. As primeiras rotas depois do login. */
import { clienteDemo, motoristaDemo } from '../cadastros'
import { apagarConta, contaLogada, CREDENCIAL_GOOGLE_DEMO, papelDo } from '../contas'
import { pendenciaDaConta, REGIOES } from '../regras'
import { json, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { E1, M1, U_ADMIN, U_CLIENTE, U_EMPRESA } from '../semente'
import { TAXAS } from '../../../taxa'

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
    metodo: 'POST', caminho: '/api/conta/encerramento',
    responder: ({ b, token }) => {
      const papel = papelDo(token)
      const logada = contaLogada(papel)
      if (!logada) return problema(404, 'Não encontrado', 'Conta não encontrada.')
      const { senha } = logada.conta
      if (senha === null ? b.credencialGoogle !== CREDENCIAL_GOOGLE_DEMO : b.senhaAtual !== senha) {
        return problema(422, 'Não deu para continuar', senha === null ? 'Confirme com a conta Google que você usa para entrar.' : 'A senha não confere.')
      }
      const pendencia = pendenciaDaConta(papel)
      if (pendencia) return problema(422, 'Conta com pendência', pendencia)
      apagarConta(logada.email)
      return new Response(null, { status: 204 })
    },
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
    metodo: 'GET', caminho: '/api/taxa',
    responder: ({ token }) => json({ percentual: { EMPRESA: TAXAS.empresa, CLIENTE: TAXAS.pessoaFisica, MOTORISTA: 0, ADMIN: 0 }[papelDo(token)] ?? 0 }),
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

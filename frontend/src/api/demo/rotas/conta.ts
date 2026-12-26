/** CEP e "quem sou eu": as primeiras rotas depois do login. */
import { clienteDemo, motoristaDemo } from '../cadastros'
import { type ContaDemo, contas } from '../contas'
import { REGIOES } from '../regras'
import { json, problema } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { E1, M1, U_ADMIN, U_CLIENTE, U_EMPRESA } from '../semente'

export const rotasDaConta: Rota<Autenticado>[] = [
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
      const papel = token.replace('demo-', '').toUpperCase() as ContaDemo['papel']
      const id = { MOTORISTA: M1, EMPRESA: U_EMPRESA, CLIENTE: U_CLIENTE, ADMIN: U_ADMIN }[papel]
      const nome = { MOTORISTA: motoristaDemo.nome, EMPRESA: 'Rafael Moreira', CLIENTE: clienteDemo.nome, ADMIN: 'Equipe Fretaí' }[papel]
      const email = Object.entries(contas).find(([, c]) => c.papel === papel)?.[0] ?? ''
      return json({ id, papel, empresaId: papel === 'EMPRESA' ? E1 : null, nome, email })
    },
  },
]

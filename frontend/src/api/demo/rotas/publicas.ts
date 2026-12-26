/** Rotas que respondem sem login: entrar, cadastrar, contestar entrega, senha e calendário. */
import { lerConta } from '../../cliente'
import { CREDENCIAL_GOOGLE_DEMO, GOOGLE_DEMO, contaLogada, contas, emailDoLink, gravarLogado, guardarConta, tokensDe } from '../contas'
import { canhotos, codigos, contestar } from '../entrega'
import { verificarData } from '../calendario'
import { invalido, json, problema } from '../resposta'
import type { Rota } from '../roteador'
import { E1, M1, U_CLIENTE, data } from '../semente'

export const rotasPublicas: Rota[] = [
  {
    metodo: 'POST', caminho: '/api/auth/login',
    responder: ({ b }) => {
      const email = String(b.email ?? '').toLowerCase()
      const conta = contas[email]
      if (!conta || conta.senha === null || b.senha !== conta.senha) {
        return problema(401, 'Login inválido', 'E-mail ou senha incorretos.')
      }
      gravarLogado(email)
      return json(tokensDe(conta.papel))
    },
  },
  // Google simulado: o botão da demonstração manda esta credencial, que vale por "voce@gmail.com".
  {
    metodo: 'POST', caminho: '/api/auth/google',
    responder: ({ b }) => {
      if (b.credencial !== CREDENCIAL_GOOGLE_DEMO) return problema(401, 'Login inválido', 'Não deu para confirmar sua conta Google. Tente de novo.')
      const conta = contas[GOOGLE_DEMO.email]
      if (!conta) {
        return json({ title: 'Conta não encontrada', detail: 'Ainda não existe conta com esse Google. Complete o cadastro para continuar.',
          status: 404, codigo: 'CADASTRO_NECESSARIO', email: GOOGLE_DEMO.email, nome: GOOGLE_DEMO.nome }, 404)
      }
      gravarLogado(GOOGLE_DEMO.email)
      return json(tokensDe(conta.papel))
    },
  },
  {
    metodo: 'POST', caminho: (p) => p === '/api/motoristas' || p === '/api/empresas' || p === '/api/clientes',
    responder: ({ p, b }) => {
      const papel = p === '/api/motoristas' ? 'MOTORISTA' : p === '/api/clientes' ? 'CLIENTE' : 'EMPRESA'
      const pessoa = (papel === 'EMPRESA' ? b.responsavel ?? {} : b) as Record<string, unknown>
      const google = pessoa.credencialGoogle === CREDENCIAL_GOOGLE_DEMO
      const email = google ? GOOGLE_DEMO.email : String(pessoa.email ?? '').toLowerCase()
      if (contas[email]) return problema(409, 'Conflito', 'Já existe uma conta com esse e-mail.')
      guardarConta(email, { senha: google ? null : String(pessoa.senha ?? ''), papel, faltaConfirmar: !google })
      return json({ id: { MOTORISTA: M1, CLIENTE: U_CLIENTE, EMPRESA: E1 }[papel], email }, 201)
    },
  },
  {
    metodo: 'GET', caminho: /^\/api\/empresas\/([0-9./-]{14,18})$/,
    responder: (_c, m) => {
      return json({ cnpj: m[1].replace(/\D/g, ''), razaoSocial: 'Transportes Exemplo Ltda', nomeFantasia: 'Exemplo Cargas', situacaoCadastral: 'ATIVA' })
    },
  },
  {
    metodo: 'POST', caminho: '/api/canhotos/contestacao',
    responder: ({ b }) => {
      const freteId = codigos[String(b.codigo ?? '').trim().toUpperCase()]
      if (!freteId) return problema(404, 'Código inválido', 'Código de contestação inválido.')
      return contestar(canhotos[freteId], String(b.motivo ?? '')) ?? new Response(null, { status: 202 })
    },
  },
  {
    metodo: 'POST', caminho: '/api/auth/senha/link',
    responder: ({ b }) => {
      const email = String(b.email ?? '').trim().toLowerCase()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return invalido({ email: 'Digite o e-mail da sua conta para receber o link.' })
      if (contas[email]) emailDoLink.gravar(email)
      return new Response(null, { status: 204 })
    },
  },
  {
    metodo: 'POST', caminho: '/api/auth/senha/nova',
    responder: ({ b }) => {
      const senha = String(b.senha ?? '')
      if (senha.length < 8 || senha.length > 72) return invalido({ senha: 'A senha deve ter entre 8 e 72 caracteres.' })
      if (b.token !== 'demo') return problema(422, 'Não deu para continuar', 'Este link não vale mais. Peça outro na tela de entrar.')
      const doLink = emailDoLink.ler()
      if (doLink && contas[doLink]) guardarConta(doLink, { ...contas[doLink], senha, faltaConfirmar: false })
      return new Response(null, { status: 204 })
    },
  },
  {
    metodo: 'POST', caminho: '/api/auth/email/confirmacao',
    responder: ({ b }) => {
      const logada = b.token === 'demo' ? contaLogada() : null
      if (!logada) return problema(422, 'Não deu para continuar', 'Este link não vale mais. Entre na conta e peça outro.')
      guardarConta(logada.email, { ...logada.conta, faltaConfirmar: false })
      return new Response(null, { status: 204 })
    },
  },
  {
    // Na API, o cookie diz de quem é a sessão. Aqui não há servidor: vale a conta que o app guardou.
    metodo: 'POST', caminho: '/api/auth/refresh',
    responder: () => {
      const conta = lerConta()
      return conta ? json(tokensDe(conta.papel)) : problema(401, 'Login inválido', 'Sessão inválida. Faça login de novo.')
    },
  },
  {
    caminho: '/api/auth/logout',
    responder: (_c) => new Response(null, { status: 204 }),
  },
  {
    metodo: 'GET', caminho: '/api/calendario/verificacao',
    responder: ({ url }) => json(verificarData(url.searchParams.get('data') ?? data(0))),
  },
]

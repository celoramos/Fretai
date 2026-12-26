import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, comoProblema } from '../api/cliente'
import type { Problema } from '../api/tipos'
import { useSessao } from '../sessao'
import { useEu } from '../useEu'
import { BotaoGoogle } from './BotaoGoogle'
import { Aviso, Campo } from './ui'

type Prova = { senhaAtual?: string; credencialGoogle?: string }

/** Fechar a conta não tem volta pelo app: diz o que acontece antes, e só fecha com a senha ou o Google de quem é dono. */
export function FecharConta() {
  const { conta } = useSessao()
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <p className="campo__ajuda">
        Você sai de todos os aparelhos e não entra mais{conta?.papel === 'EMPRESA' && ', e a empresa sai do Fretaí junto'}. O histórico de fretes e pagamentos fica guardado. Não dá para reabrir a conta pelo app.
      </p>
      {aberto
        ? <Confirmar usuarioId={conta?.usuarioId} desistir={() => setAberto(false)} />
        : <button type="button" className="botao botao--secundario fechar-conta__botao" onClick={() => setAberto(true)}>Fechar a conta</button>}
    </>
  )
}

function Confirmar({ usuarioId, desistir }: { usuarioId?: string; desistir: () => void }) {
  const { pessoa } = useEu(usuarioId)
  const { sair } = useSessao()
  const navegar = useNavigate()
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [pendencia, setPendencia] = useState<Problema | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function fechar(prova: Prova) {
    setErro(null)
    setPendencia(null)
    setEnviando(true)
    try {
      await api('POST', '/api/conta/encerramento', prova)
      await sair('Sua conta foi fechada.')
      navegar('/entrar', { replace: true })
    } catch (falha) {
      const p = comoProblema(falha)
      if (p.title === 'Conta com pendência') setPendencia(p)
      else setErro(p.detail)
      setEnviando(false)
    }
  }

  function comSenha(e: FormEvent) {
    e.preventDefault()
    if (!senha) return setErro('Digite a sua senha para fechar a conta.')
    void fechar({ senhaAtual: senha })
  }

  if (!pessoa) return <p role="status" className="campo__ajuda">Carregando…</p>
  const botaoDesistir = <button type="button" className="botao botao--fantasma" disabled={enviando} onClick={desistir}>Desistir</button>
  return (
    <form className="perfil-m__form" onSubmit={comSenha} noValidate>
      {pendencia && <Aviso tom="perigo" titulo="Ainda não dá para fechar">{pendencia.detail}</Aviso>}
      {pessoa.temSenha ? (
        <>
          <Campo id="senhaFechar" rotulo="Sua senha" erro={erro ?? undefined} ajuda="A senha confirma que é você.">
            <input id="senhaFechar" type="password" className="campo__entrada" autoComplete="current-password" maxLength={72} autoFocus
              value={senha} onChange={(e) => { setSenha(e.target.value); setErro(null) }}
              aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'senhaFechar-erro' : 'senhaFechar-ajuda'} />
          </Campo>
          <div className="perfil-m__acoes">
            <button type="submit" className="botao botao--secundario fechar-conta__botao" disabled={enviando}>{enviando ? 'Fechando…' : 'Fechar de vez'}</button>
            {botaoDesistir}
          </div>
        </>
      ) : (
        <div className="campo">
          <p className="campo__ajuda">Para fechar de vez, confirme com a conta Google que você usa para entrar.</p>
          {enviando ? <p role="status" className="campo__ajuda">Fechando…</p> : <BotaoGoogle texto="continue_with" aoReceber={(credencial) => { void fechar({ credencialGoogle: credencial }) }} />}
          {erro && <p className="campo__erro" role="alert">{erro}</p>}
          <div className="perfil-m__acoes">{botaoDesistir}</div>
        </div>
      )}
    </form>
  )
}

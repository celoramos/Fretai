import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, comoProblema, CONTA_ATUALIZADA, MODO_DEMO } from '../api/cliente'
import type { Papel, Problema } from '../api/tipos'
import { useSessao } from '../sessao'
import { useEu } from '../useEu'
import { Aviso } from './ui'

/** O que fica esperando o e-mail. O administrador não passa por aqui: o e-mail dele vem do servidor. */
const PARA: Record<Papel, string | null> = {
  CLIENTE: 'pedir um frete', EMPRESA: 'publicar e fechar fretes', MOTORISTA: 'propor e pegar fretes', ADMIN: null,
}

const atualizar = () => window.dispatchEvent(new Event(CONTA_ATUALIZADA))

/** Enquanto a pessoa não abre o link do cadastro, o aviso fica no alto de todas as telas. Depois, nada aparece. */
export function ConfirmeEmail() {
  const { conta } = useSessao()
  const para = conta && PARA[conta.papel]
  return para ? <Faixa usuarioId={conta.usuarioId} para={para} /> : null
}

function Faixa({ usuarioId, para }: { usuarioId: string; para: string }) {
  const { pessoa } = useEu(usuarioId)
  const [envio, setEnvio] = useState<'parado' | 'enviando' | 'enviado'>('parado')
  const [problema, setProblema] = useState<Problema | null>(null)
  const falta = pessoa?.emailConfirmado === false

  // O link abre em outra aba: ao voltar para esta, o aviso some sem recarregar a página.
  useEffect(() => {
    if (!falta) return
    const voltou = () => { if (document.visibilityState === 'visible') atualizar() }
    document.addEventListener('visibilitychange', voltou)
    return () => document.removeEventListener('visibilitychange', voltou)
  }, [falta])

  if (!pessoa || !falta) return null

  async function mandar() {
    setProblema(null)
    setEnvio('enviando')
    try {
      await api('POST', '/api/auth/email/link')
      setEnvio('enviado')
    } catch (falha) {
      const p = comoProblema(falha)
      setEnvio('parado')
      // 409: já confirmou, em outro aparelho. O aviso é que está atrasado.
      if (p.status === 409) atualizar()
      else setProblema(p)
    }
  }

  return (
    <div className="confirme-email so-na-tela">
      <Aviso tom="alerta" titulo="Confirme o seu e-mail"
        acao={<button type="button" className="botao botao--secundario" disabled={envio === 'enviando'} onClick={mandar}>{envio === 'enviando' ? 'Mandando…' : 'Mandar outro link'}</button>}>
        Mandamos um link para {pessoa.email}. Abra o link para {para}. Se não achar, olhe também no spam.
      </Aviso>
      <p role="status" className="confirme-email__estado">{envio === 'enviado' && 'Mandamos outro link. Vale o mais novo.'}</p>
      {problema && <p role="alert" className="campo__erro">{problema.detail}</p>}
      {MODO_DEMO && <p className="detalhe">Na demonstração, <Link to="/confirmar-email?token=demo">o link é este</Link>.</p>}
    </div>
  )
}

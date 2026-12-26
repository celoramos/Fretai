import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, comoProblema, CONTA_ATUALIZADA } from '../api/cliente'
import type { Problema } from '../api/tipos'
import { Marca } from '../components/Marca'
import { Aviso } from '../components/ui'
import { useSessao } from '../sessao'
import { useTitulo } from '../useTitulo'

const SEM_TOKEN: Problema = { title: 'Link incompleto', detail: '', status: 422 }

/**
 * O link que chega no e-mail do cadastro. Confirma no toque, e não ao abrir: antivírus e leitor de e-mail abrem os
 * links sozinhos, e isso confirmaria uma conta que outra pessoa criou com este e-mail.
 */
export function ConfirmarEmail() {
  useTitulo('Confirmar e-mail')
  const [params] = useSearchParams()
  const token = params.get('token')
  const { conta } = useSessao()
  const [fase, setFase] = useState<'parado' | 'enviando' | 'confirmado'>('parado')
  const [problema, setProblema] = useState<Problema | null>(token ? null : SEM_TOKEN)

  async function confirmar() {
    setProblema(null)
    setFase('enviando')
    try {
      await api('POST', '/api/auth/email/confirmacao', { token })
      setFase('confirmado')
      window.dispatchEvent(new Event(CONTA_ATUALIZADA))
    } catch (falha) {
      setFase('parado')
      setProblema(comoProblema(falha))
    }
  }

  const linkMorto = problema?.status === 422
  return (
    <main className="entrar entrar--so-form">
      <div className="entrar__coluna">
        <Link to="/" className="entrar__marca" aria-label="Fretaí, entrar no app"><Marca /></Link>
        <div className="formulario">
          <div className="entrar__cabeca">
            <h1 className="entrar__h1">{fase === 'confirmado' ? 'E-mail confirmado' : 'Confirmar e-mail'}</h1>
            {!linkMorto && (
              <p className="entrar__sub">
                {fase === 'confirmado' ? 'Sua conta está pronta para usar.' : 'Toque no botão para dizer que a conta do Fretaí com este e-mail é sua.'}
              </p>
            )}
          </div>
          <div aria-live="polite">{problema && <Falha problema={problema} />}</div>
          {fase === 'confirmado' || linkMorto
            ? <Link to="/" className="botao botao--primario botao--largo">{conta ? 'Ir para a minha conta' : 'Entrar'}</Link>
            : <button type="button" className="botao botao--primario botao--largo" disabled={fase === 'enviando'} onClick={confirmar}>{fase === 'enviando' ? 'Confirmando…' : 'Confirmar e-mail'}</button>}
        </div>
      </div>
    </main>
  )
}

function Falha({ problema }: { problema: Problema }) {
  if (problema.status !== 422) return <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>
  return (
    <Aviso tom="perigo" titulo="Este link não vale mais.">
      Os links valem 2 dias, e pedir outro desliga o anterior. Entre na sua conta e toque em Mandar outro link.
    </Aviso>
  )
}

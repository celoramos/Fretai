import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, comoProblema } from '../../api/cliente'
import type { Motorista, PerfilMotorista, Veiculo } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { Avatar } from '../../components/Avatar'
import { BotaoGoogle } from '../../components/BotaoGoogle'
import { CabecalhoPagina } from '../../components/CabecalhoPagina'
import { ConferirRosto } from '../../components/ConferirRosto'
import { BotaoTema } from '../../components/Layouts'
import { Aviso, ErroCarga, Esqueleto } from '../../components/ui'
import { telefone as comMascara } from '../../formato'
import { useComputador } from '../../largura'
import { useSessao } from '../../sessao'
import { useTitulo } from '../../useTitulo'
import { Bloco } from './perfil/Bloco'
import { Veiculos } from './perfil/Veiculos'

const RAIOS = [10, 25, 50] as const

/** O tipo de chave Pix só ajuda a pessoa a digitar e a conferir o formato; a API recebe a chave. */
const TIPOS_PIX = {
  CELULAR: { rotulo: 'Celular', exemplo: '(71) 98877-1234', modo: 'tel', valida: (s: string) => /^\d{10,11}$/.test(s.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')) },
  CPF: { rotulo: 'CPF', exemplo: '000.000.000-00', modo: 'numeric', valida: (s: string) => s.replace(/\D/g, '').length === 11 },
  EMAIL: { rotulo: 'E-mail', exemplo: 'voce@email.com', modo: 'email', valida: (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim()) },
  ALEATORIA: { rotulo: 'Chave aleatória', exemplo: '123e4567-e89b-12d3-a456-426614174000', modo: 'text', valida: (s: string) => /^[0-9a-f-]{32,36}$/i.test(s.trim()) },
} as const
type TipoPix = keyof typeof TIPOS_PIX

/*
 * O perfil do motorista, como no canvas: quem ele é (nota, fretes e documentos), contato, a chave Pix
 * onde o dinheiro cai, os veículos com que roda, os avisos de frete novo e os documentos. No celular,
 * o tema e o Sair ficam aqui, porque o motorista não tem barra de cima.
 */
export function Perfil() {
  useTitulo('Perfil')
  const computador = useComputador()
  const { tokens, sair } = useSessao()
  const navegar = useNavigate()
  const id = tokens?.usuarioId ?? ''
  const [estado, recarregar] = useRecurso(async () => {
    const [motorista, reputacao, veiculos] = await Promise.all([
      api<Motorista>('GET', `/api/motoristas/${id}`),
      api<PerfilMotorista>('GET', `/api/motoristas/${id}/perfil`).catch(() => null),
      api<Veiculo[]>('GET', `/api/motoristas/${id}/veiculos`),
    ])
    return { motorista, reputacao, veiculos }
  }, [id])

  if (estado.fase === 'carregando') return <div className="perfil-m">{estado.mostrarEsqueleto && <><Esqueleto linhas={2} /><Esqueleto linhas={3} /><Esqueleto linhas={4} /></>}</div>
  if (estado.fase === 'erro') return <div className="perfil-m"><ErroCarga problema={estado.problema} tentarDeNovo={recarregar} /></div>

  const { motorista, reputacao, veiculos } = estado.dados
  const docs = reputacao?.documentosVerificados ?? []
  return (
    <div className="perfil-m">
      {computador ? <h1 className="titulo-pagina meus-m__titulo">Perfil</h1> : <CabecalhoPagina titulo="Perfil"><BotaoTema /></CabecalhoPagina>}

      <Voce motorista={motorista} reputacao={reputacao} docs={docs} />

      <div className="perfil-m__grade">
        <Contato motorista={motorista} />
        <ChavePix motorista={motorista} />
        <Veiculos motoristaId={motorista.id} veiculos={veiculos} aoMudar={recarregar} />
        <Avisos motorista={motorista} />
        <ConferirRosto motoristaId={motorista.id} />
        <DocumentosConferidos docs={docs} />
      </div>

      <button type="button" className="botao botao--secundario botao--largo perfil-m__sair" onClick={async () => { await sair(); navegar('/entrar') }}>Sair</button>
    </div>
  )
}

/** Quem é o motorista, como a empresa vê: nota, fretes e documentos conferidos. */
function Voce({ motorista, reputacao, docs }: { motorista: Motorista; reputacao: PerfilMotorista | null; docs: string[] }) {
  return (
    <section className="perfil-m__voce" aria-label="Você">
      <Avatar nome={motorista.nome} grande />
      <span className="quem__texto">
        <strong>{motorista.nome}</strong>
        {reputacao && <span>{reputacao.mediaNotas != null ? `Nota ${reputacao.mediaNotas.toLocaleString('pt-BR', { minimumFractionDigits: 1 })}` : 'Sem nota ainda'} · {reputacao.fretesConcluidos} {reputacao.fretesConcluidos === 1 ? 'frete' : 'fretes'}</span>}
        <span className={docs.length >= 2 ? 'perfil-m__docs perfil-m__docs--ok' : 'perfil-m__docs'}>
          {docs.length >= 2 ? 'CNH e CRLV conferidos' : docs.length === 1 ? `${docs[0]} conferida; falta ${docs[0] === 'CNH' ? 'o CRLV' : 'a CNH'}` : 'Documentos ainda não conferidos'}
        </span>
      </span>
    </section>
  )
}

function DocumentosConferidos({ docs }: { docs: string[] }) {
  return (
    <Bloco id="t-docs" titulo="Documentos">
      <ul className="perfil-m__lista">
        {['CNH', 'CRLV'].map((d) => (
          <li key={d} className="perfil-m__linha"><span>{d}</span><span className={docs.includes(d) ? 'perfil-m__ok' : 'perfil-m__pendente'}>{docs.includes(d) ? 'Conferido' : 'Pendente'}</span></li>
        ))}
      </ul>
      <p className="frete-c__texto--menor">A CNH e o CRLV vão em cada frete fechado, pela tela do frete. Um administrador confere antes do primeiro frete.</p>
      <Link to="/motorista/meus-fretes" className="botao botao--secundario">Enviar pelos meus fretes</Link>
    </Bloco>
  )
}

function Contato({ motorista }: { motorista: Motorista }) {
  // A API guarda o telefone só com dígitos: o campo abre com o DDD entre parênteses, como a pessoa digita.
  const [telefone, setTelefone] = useState(() => comMascara(motorista.telefone))
  const [enviando, setEnviando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setSalvo(false)
    setEnviando(true)
    try {
      await api('PUT', `/api/motoristas/${motorista.id}`, { nome: motorista.nome, telefone: telefone.trim() })
      setSalvo(true)
    } catch (falha) {
      const p = comoProblema(falha)
      setErro(p.erros?.telefone ?? p.detail)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Bloco id="t-contato" titulo="Contato">
      <form className="perfil-m__form" onSubmit={salvar} noValidate>
        <div className="campo">
          <label htmlFor="celular" className="campo__rotulo">Celular com WhatsApp</label>
          <input id="celular" type="tel" className="campo__entrada" autoComplete="tel" value={telefone} onChange={(e) => { setTelefone(e.target.value); setSalvo(false) }}
            aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'celular-erro' : undefined} />
          {erro && <p id="celular-erro" className="campo__erro">{erro}</p>}
        </div>
        <div className="campo">
          <label htmlFor="email" className="campo__rotulo">E-mail</label>
          <input id="email" type="email" className="campo__entrada" value={motorista.email} readOnly aria-describedby="email-ajuda" />
          <p id="email-ajuda" className="campo__ajuda">O e-mail é a sua entrada no Fretaí e não muda por aqui.</p>
        </div>
        <button type="submit" className="botao botao--secundario" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar contato'}</button>
        {salvo && <p role="status" className="perfil-m__ok">Contato salvo.</p>}
      </form>
    </Bloco>
  )
}

function ChavePix({ motorista }: { motorista: Motorista }) {
  const [tipo, setTipo] = useState<TipoPix>('CELULAR')
  const [chave, setChave] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [salva, setSalva] = useState(motorista.temChavePix)
  const [acabouDeSalvar, setAcabouDeSalvar] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  // Trocar a chave muda para onde vai o dinheiro: a API pede prova de que é o dono da conta, não só a sessão.
  const [senha, setSenha] = useState('')
  const [erroProva, setErroProva] = useState<string | null>(null)
  const t = TIPOS_PIX[tipo]

  function chaveConfere() {
    setErro(null)
    setErroProva(null)
    setAcabouDeSalvar(false)
    if (t.valida(chave)) return true
    setErro(`Confira a chave: não parece ${tipo === 'EMAIL' ? 'um e-mail' : tipo === 'ALEATORIA' ? 'uma chave aleatória' : `um ${t.rotulo.toLowerCase()}`}.`)
    return false
  }

  async function enviar(prova: { senhaAtual?: string; credencialGoogle?: string }) {
    setEnviando(true)
    try {
      await api('PUT', `/api/motoristas/${motorista.id}/chave-pix`, { chavePix: chave.trim(), ...prova })
      setSalva(true)
      setAcabouDeSalvar(true)
      setChave('')
      setSenha('')
    } catch (falha) {
      const p = comoProblema(falha)
      // Chave com formato errado volta no campo da chave; senha que não confere ou tentativas demais, na prova.
      if (p.erros?.chavePix || p.status === 400) setErro(p.erros?.chavePix ?? p.detail)
      else setErroProva(p.detail)
    } finally {
      setEnviando(false)
    }
  }

  function salvar(e: FormEvent) {
    e.preventDefault()
    if (!chaveConfere()) return
    if (!senha) return setErroProva('Digite a sua senha para trocar a chave.')
    void enviar({ senhaAtual: senha })
  }

  function confirmarComGoogle(credencial: string) {
    if (chaveConfere()) void enviar({ credencialGoogle: credencial })
  }

  return (
    <Bloco id="t-pix" titulo="Chave Pix para receber">
      {!salva && <Aviso tom="alerta" titulo="Falta a chave Pix.">Sem ela, o dinheiro dos fretes não tem para onde ir.</Aviso>}
      {salva && !acabouDeSalvar && <p className="frete-c__texto--menor">Você já tem uma chave cadastrada. Por segurança ela não volta para a tela; salve outra para trocar.</p>}
      <form className="perfil-m__form" onSubmit={salvar} noValidate>
        <div className="perfil-m__par">
          <div className="campo">
            <label htmlFor="tipoPix" className="campo__rotulo">Tipo de chave</label>
            <select id="tipoPix" className="campo__entrada" value={tipo} onChange={(e) => { setTipo(e.target.value as TipoPix); setErro(null) }}>
              {(Object.keys(TIPOS_PIX) as TipoPix[]).map((k) => <option key={k} value={k}>{TIPOS_PIX[k].rotulo}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="chavePix" className="campo__rotulo">Chave</label>
            <input id="chavePix" className="campo__entrada" inputMode={t.modo} autoComplete="off" spellCheck={false} maxLength={77} placeholder={t.exemplo}
              value={chave} onChange={(e) => setChave(e.target.value)} aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'chavePix-erro' : undefined} />
            {erro && <p id="chavePix-erro" className="campo__erro">{erro}</p>}
          </div>
        </div>
        {motorista.temSenha
          ? <ProvaComSenha senha={senha} setSenha={setSenha} erroProva={erroProva} setErroProva={setErroProva} enviando={enviando} />
          : <ProvaComGoogle enviando={enviando} erroProva={erroProva} confirmarComGoogle={confirmarComGoogle} />}
        {acabouDeSalvar && <p role="status" className="perfil-m__ok">Chave salva. O dinheiro dos fretes vai para ela.</p>}
      </form>
    </Bloco>
  )
}

/** Quem tem senha confirma a troca da chave com ela. */
function ProvaComSenha({ senha, setSenha, erroProva, setErroProva, enviando }: {
  senha: string; setSenha: (s: string) => void; erroProva: string | null; setErroProva: (e: string | null) => void; enviando: boolean
}) {
  return (
    <>
      <div className="campo">
        <label htmlFor="senhaPix" className="campo__rotulo">Sua senha</label>
        <input id="senhaPix" type="password" className="campo__entrada" autoComplete="current-password" maxLength={72} aria-required="true"
          value={senha} onChange={(e) => { setSenha(e.target.value); setErroProva(null) }}
          aria-invalid={erroProva ? true : undefined} aria-describedby={erroProva ? 'senhaPix-erro' : 'senhaPix-ajuda'} />
        {erroProva
          ? <p id="senhaPix-erro" className="campo__erro">{erroProva}</p>
          : <p id="senhaPix-ajuda" className="campo__ajuda">A senha confirma que é você: a chave decide para onde vai o seu dinheiro.</p>}
      </div>
      <button type="submit" className="botao botao--secundario" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar chave Pix'}</button>
    </>
  )
}

/** Quem entra só com o Google confirma a troca com a conta Google. */
function ProvaComGoogle({ enviando, erroProva, confirmarComGoogle }: { enviando: boolean; erroProva: string | null; confirmarComGoogle: (credencial: string) => void }) {
  return (
    <div className="campo">
      <p className="campo__ajuda">Para salvar, confirme que é você com a conta Google que você usa para entrar.</p>
      {enviando ? <p role="status" className="campo__ajuda">Salvando…</p> : <BotaoGoogle texto="continue_with" aoReceber={confirmarComGoogle} />}
      {erroProva && <p className="campo__erro" role="alert">{erroProva}</p>}
    </div>
  )
}

function Avisos({ motorista }: { motorista: Motorista }) {
  const [cep, setCep] = useState('')
  const [raio, setRaio] = useState<number>(25)
  const [feriado, setFeriado] = useState(motorista.aceitaFeriado)
  const [estado, setEstado] = useState<{ fase: 'parado' | 'salvando' } | { fase: 'salvo'; texto: string } | { fase: 'erro'; texto: string }>({ fase: 'parado' })

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const d = cep.replace(/\D/g, '')
    if (d && d.length !== 8) return setEstado({ fase: 'erro', texto: 'Digite os 8 números do CEP.' })
    setEstado({ fase: 'salvando' })
    try {
      if (d) await api('PUT', `/api/motoristas/${motorista.id}/base`, { cep: `${d.slice(0, 5)}-${d.slice(5)}`, raioKm: raio })
      if (feriado !== motorista.aceitaFeriado) await api('PATCH', `/api/motoristas/${motorista.id}/preferencias`, { aceitaFeriado: feriado })
      setEstado({ fase: 'salvo', texto: `${d ? `Você recebe aviso de frete a até ${raio} km do CEP ${d.slice(0, 5)}-${d.slice(5)}.` : 'Preferências salvas.'} ${feriado ? 'Frete em feriado também.' : 'Frete em feriado, não.'}` })
    } catch (falha) {
      setEstado({ fase: 'erro', texto: comoProblema(falha).detail })
    }
  }

  return (
    <Bloco id="t-avisos" titulo="Avisos de frete novo">
      <form className="perfil-m__form" onSubmit={salvar} noValidate>
        <div className="campo">
          <label htmlFor="base" className="campo__rotulo">Sua base (CEP)</label>
          <input id="base" inputMode="numeric" autoComplete="postal-code" className="campo__entrada campo__entrada--cep" placeholder="00000-000" value={cep} onChange={(e) => setCep(e.target.value)} />
        </div>
        <div className="busca-m__raios" role="group" aria-label="Raio dos avisos">
          {RAIOS.map((r) => <button key={r} type="button" className="busca-m__raio" aria-pressed={raio === r} onClick={() => setRaio(r)}>{r} km</button>)}
        </div>
        <label className="cadastro__aceite"><input type="checkbox" checked={feriado} onChange={(e) => setFeriado(e.target.checked)} /><span>Aceito frete em feriado</span></label>
        <button type="submit" className="botao botao--secundario" disabled={estado.fase === 'salvando'}>{estado.fase === 'salvando' ? 'Salvando…' : 'Salvar avisos'}</button>
        <div aria-live="polite">
          {estado.fase === 'salvo' && <p role="status" className="perfil-m__ok">{estado.texto}</p>}
          {estado.fase === 'erro' && <p className="campo__erro" role="alert">{estado.texto}</p>}
        </div>
      </form>
    </Bloco>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, comoProblema } from '../api/cliente'
import type { Problema, SituacaoIdentidade } from '../api/tipos'
import { useRecurso } from '../api/useRecurso'
import { prepararFoto } from '../foto'
import { textoSituacao } from '../rosto'
import { CameraSelfie } from './CameraSelfie'
import { FecharFolha, Folha } from './Folha'
import { GuiaDeFoto } from './Frota'
import { Aviso, ErroCarga, Esqueleto } from './ui'

type Passo = 'aviso' | 'cnh' | 'selfie' | 'resultado'

const COR_DA_SITUACAO = { APROVADA: 'perfil-m__ok', EM_REVISAO: 'perfil-m__pendente', RECUSADA: 'doc doc--recusado', NENHUMA: 'perfil-m__pendente' } as const

/*
 * O cadastro facial no Perfil: a selfie comparada com a foto da CNH. Sem ele o motorista não manda proposta,
 * e é para cá que o erro IDENTIDADE_NECESSARIA leva (/motorista/perfil#rosto). Os passos abrem numa folha:
 * o aviso do que fica guardado, a foto da CNH e a selfie pela câmera da frente.
 */
export function ConferirRosto({ motoristaId }: { motoristaId: string }) {
  const [estado, recarregar] = useRecurso(
    () => api<SituacaoIdentidade>('GET', `/api/motoristas/${motoristaId}/identidade`), [motoristaId])
  const [aberta, setAberta] = useState(false)
  const [passo, setPasso] = useState<Passo>('aviso')
  const [cnh, setCnh] = useState<Blob | null>(null)
  const [preparando, setPreparando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const [resultado, setResultado] = useState<SituacaoIdentidade | null>(null)
  const secao = useRef<HTMLElement>(null)
  const { hash } = useLocation()

  // Quem chega pelo erro da proposta cai direto aqui, e não no topo do Perfil.
  useEffect(() => {
    if (hash === '#rosto' && estado.fase === 'pronto') secao.current?.scrollIntoView({ block: 'start' })
  }, [hash, estado.fase])

  function abrir() {
    setPasso('aviso')
    setCnh(null)
    setProblema(null)
    setResultado(null)
    setAberta(true)
  }

  function fechar() {
    setAberta(false)
    if (resultado) recarregar()
  }

  async function escolherCnh(arquivo: File | undefined) {
    if (!arquivo) return
    setPreparando(true)
    setProblema(null)
    try {
      setCnh(await prepararFoto(arquivo))
      setPasso('selfie')
    } catch (falha) {
      setProblema(comoProblema(falha, 'Foto da CNH'))
    } finally {
      setPreparando(false)
    }
  }

  async function enviar(quadros: Blob[]) {
    if (!cnh) return
    setEnviando(true)
    setProblema(null)
    try {
      const dados = new FormData()
      dados.append('cnh', cnh, 'cnh.jpg')
      quadros.forEach((q, i) => dados.append('quadros', q, `quadro-${i + 1}.jpg`))
      setResultado(await api<SituacaoIdentidade>('POST', `/api/motoristas/${motoristaId}/identidade`, dados))
      setPasso('resultado')
    } catch (falha) {
      setProblema(comoProblema(falha, 'Não deu para conferir'))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section ref={secao} id="rosto" className="perfil-m__bloco" aria-labelledby="t-rosto">
      <h2 id="t-rosto">Rosto</h2>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <Esqueleto linhas={2} />}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && <Situacao situacao={estado.dados} abrir={abrir} />}

      <Folha aberta={aberta} rotulo="Conferir meu rosto" aoFechar={fechar}>
        <header className="folha__topo">
          <h2 className="folha__titulo">Conferir meu rosto</h2>
          <FecharFolha aoFechar={fechar} />
        </header>

        {/* Só com a folha aberta: fechada, a câmera da selfie desliga junto. */}
        {aberta && (
          <PassoDaFolha passo={passo} preparando={preparando} enviando={enviando} resultado={resultado}
            comecar={() => setPasso('cnh')} escolherCnh={escolherCnh} enviar={enviar} fechar={fechar} />
        )}

        <div aria-live="polite">
          {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
        </div>
      </Folha>
    </section>
  )
}

/** O passo da folha aberta: o aviso do que fica guardado, a foto da CNH, a selfie e o resultado. */
function PassoDaFolha({ passo, preparando, enviando, resultado, comecar, escolherCnh, enviar, fechar }: {
  passo: Passo
  preparando: boolean
  enviando: boolean
  resultado: SituacaoIdentidade | null
  comecar: () => void
  escolherCnh: (arquivo: File | undefined) => void
  enviar: (quadros: Blob[]) => void
  fechar: () => void
}) {
  if (passo === 'aviso') {
    return (
      <>
        <ul className="rosto__guias">
          <li><GuiaDeFoto guia="CNH" />1. CNH aberta</li>
          <li><GuiaDeFoto guia="ROSTO" />2. Selfie de frente</li>
        </ul>
        <p className="folha__texto">Você manda a foto da CNH e uma selfie, e um administrador confere se as duas são suas. É assim que as empresas sabem que quem dirige é você.</p>
        <p className="folha__aviso">
          A selfie é apagada depois dessa conferência. Fica o resultado e o desenho do seu rosto, cifrado, para conferir
          de novo na saída dos fretes que pedirem. Se você desativar a conta, ele é apagado.
        </p>
        <Link to="/privacidade" className="link-acao">Política de privacidade</Link>
        <button type="button" className="botao botao--primario botao--largo" onClick={comecar}>Começar</button>
      </>
    )
  }
  if (passo === 'cnh') {
    return (
      <>
        <h3 className="rosto__passo">1. Foto da CNH</h3>
        <div className="guia-foto"><GuiaDeFoto guia="CNH" /><p>Aberta e fora do plástico, com a sua foto aparecendo inteira.</p></div>
        <label className="botao botao--primario botao--largo">
          <input type="file" accept="image/*" capture="environment" className="visualmente-oculto" disabled={preparando}
            onChange={(e) => { escolherCnh(e.target.files?.[0]); e.target.value = '' }} />
          {preparando ? 'Preparando a foto…' : 'Fotografar a CNH'}
        </label>
      </>
    )
  }
  if (passo === 'selfie') {
    return (
      <>
        <h3 className="rosto__passo">2. Selfie</h3>
        <CameraSelfie onPronto={enviar} onCancelar={fechar} enviando={enviando} />
      </>
    )
  }
  if (!resultado) return null
  return (
    <>
      <p className={COR_DA_SITUACAO[resultado.status]}>{textoSituacao(resultado.status)}</p>
      <p className="folha__texto">
        Recebemos a CNH e a selfie. Um administrador vai conferir as duas, e avisamos no WhatsApp quando sair a resposta.
        Até lá, dá para ver os fretes, mas não para mandar proposta.
      </p>
      <button type="button" className="botao botao--primario botao--largo" onClick={fechar}>Fechar</button>
    </>
  )
}

function Situacao({ situacao, abrir }: { situacao: SituacaoIdentidade; abrir: () => void }) {
  const podeEnviar = situacao.status === 'NENHUMA' || situacao.status === 'RECUSADA'
  return (
    <>
      <p className={COR_DA_SITUACAO[situacao.status]}>{textoSituacao(situacao.status)}</p>
      <p className="frete-c__texto--menor">
        {situacao.status === 'APROVADA' && 'As empresas veem “Rosto conferido” no seu perfil.'}
        {situacao.status === 'EM_REVISAO' && 'Um administrador está conferindo a CNH e a selfie. Avisamos no WhatsApp quando sair a resposta.'}
        {situacao.status === 'RECUSADA' && `Motivo: ${situacao.motivoRecusa ?? 'não informado'}. Você pode tentar de novo.`}
        {situacao.status === 'NENHUMA' && 'Para mandar proposta, você precisa ter o rosto e a CNH conferidos por um administrador. O envio leva menos de um minuto.'}
      </p>
      {podeEnviar && (
        <button type="button" className="botao botao--primario" onClick={abrir}>
          {situacao.status === 'RECUSADA' ? 'Conferir de novo' : 'Conferir meu rosto'}
        </button>
      )}
    </>
  )
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { IdentidadePendente, Problema } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { Aviso, Campo, ErroCarga, Esqueleto, Vazio } from '../../components/ui'
import { abrirLinkTemporario } from '../../documento'
import { dataHora } from '../../formato'
import { useTitulo } from '../../useTitulo'

type Saida = 'aprovado' | 'recusado'

const porcento = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

/*
 * Rostos em revisão: o cadastro facial em que a selfie não bateu com a CNH na hora. O admin abre as duas
 * fotos lado a lado (cada abertura fica registrada) e decide. Aprovado, o motorista passa a negociar; recusado,
 * ele lê o motivo e pode tentar de novo. Nos dois casos a selfie sai do armazenamento, e não há volta por aqui.
 */
export function IdentidadesAdmin() {
  useTitulo('Rostos para conferir')
  const [estado, recarregar] = useRecurso(() => api<IdentidadePendente[]>('GET', '/api/identidades/pendentes'), [])
  const [saidos, setSaidos] = useState<{ id: string; saida: Saida }[]>([])
  const fila = estado.fase === 'pronto' ? estado.dados.filter((i) => !saidos.some((s) => s.id === i.id)) : []
  const quantos = (saida: Saida) => saidos.filter((s) => s.saida === saida).length

  return (
    <div className="fila">
      <header className="fila__cabeca">
        <h1 className="titulo-pagina">Rostos para conferir</h1>
        <p className="detalhe">Do mais antigo para o mais novo. A selfie não bateu com a foto da CNH na hora: compare as duas. Aprovado, o motorista passa a negociar fretes. Recusado, ele lê o motivo e tenta de novo.</p>
      </header>
      <div className="perfil__estado" aria-live="polite">
        {(['aprovado', 'recusado'] as const).map((s) => quantos(s) > 0 && (
          <p key={s} className="perfil__ok">{quantos(s) === 1 ? `1 rosto ${s}.` : `${quantos(s)} rostos ${s}s.`}</p>
        ))}
      </div>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <><Esqueleto linhas={3} /><Esqueleto linhas={3} /></>}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && fila.length === 0 && (
        <Vazio titulo="Nenhum rosto esperando.">Quando a selfie de um motorista não bater com a CNH, o cadastro entra aqui.</Vazio>
      )}
      {fila.length > 0 && (
        <ul className="fila__lista">
          {fila.map((i) => <ItemRosto key={i.id} item={i} aoSair={(saida) => setSaidos((v) => [...v, { id: i.id, saida }])} />)}
        </ul>
      )}
    </div>
  )
}

function ItemRosto({ item, aoSair }: { item: IdentidadePendente; aoSair: (saida: Saida) => void }) {
  const [abertas, setAbertas] = useState({ cnh: false, selfie: false })
  const [modo, setModo] = useState<'parado' | 'aprovar' | 'recusar'>('parado')
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState<'cnh' | 'selfie' | Saida | null>(null)
  const [problema, setProblema] = useState<Problema | null>(null)
  const pergunta = useRef<HTMLParagraphElement>(null)
  const campoMotivo = useRef<HTMLTextAreaElement>(null)
  // A pergunta e o motivo abrem no lugar dos botões: o foco vai para eles, para o leitor de tela ler o que mudou.
  useEffect(() => {
    if (modo === 'aprovar') pergunta.current?.focus()
    if (modo === 'recusar') campoMotivo.current?.focus()
  }, [modo])

  async function abrir(qual: 'cnh' | 'selfie') {
    setOcupado(qual)
    setProblema(null)
    try {
      await abrirLinkTemporario(qual === 'cnh' ? `/api/motoristas/${item.motoristaId}/identidade/cnh/link` : `/api/identidades/${item.id}/selfie/link`)
      setAbertas((a) => ({ ...a, [qual]: true }))
    } catch (falha) {
      setProblema(comoProblema(falha))
    } finally {
      setOcupado(null)
    }
  }

  async function aprovar() {
    setOcupado('aprovado')
    setProblema(null)
    try {
      await api('POST', `/api/identidades/${item.id}/aprovacao`)
      aoSair('aprovado')
    } catch (falha) {
      setProblema(comoProblema(falha))
      setOcupado(null)
    }
  }

  async function recusar(e: FormEvent) {
    e.preventDefault()
    setOcupado('recusado')
    setProblema(null)
    try {
      await api('POST', `/api/identidades/${item.id}/recusa`, { motivo: motivo.trim() })
      aoSair('recusado')
    } catch (falha) {
      setProblema(comoProblema(falha))
      setOcupado(null)
      requestAnimationFrame(() => campoMotivo.current?.focus())
    }
  }

  const voltar = () => { setModo('parado'); setProblema(null) }
  const erroMotivo = problema?.erros?.motivo
  const idMotivo = `motivo-rosto-${item.id}`
  const naoViu = [!abertas.cnh && 'a CNH', !abertas.selfie && 'a selfie'].filter(Boolean).join(' nem ')
  return (
    <li className="cartao fila__item">
      <div className="fila__dados">
        <p className="fila__titulo">Rosto <span className="fila__de">de {item.nomeMotorista}</span></p>
        <p className="detalhe">Enviado {dataHora(item.enviadaEm)}</p>
        <p className="detalhe">
          {item.similaridade == null ? 'Não achamos rosto na foto da CNH.' : `Parecido com a CNH: ${porcento.format(Math.max(0, item.similaridade))}`}
          {' · '}Prova de vida: {porcento.format(item.confiancaVida)}
        </p>
      </div>
      <div className="fila__fim" aria-live="polite">
        {problema && !erroMotivo && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
        {modo === 'aprovar' && (
          <>
            <p ref={pergunta} tabIndex={-1} className="fila__pergunta">
              {naoViu ? `Você ainda não abriu ${naoViu}. ` : ''}
              Depois de aprovado, o motorista passa a negociar fretes e a selfie é apagada. Não há como desfazer por aqui.
            </p>
            <div className="fila__acoes">
              <button type="button" className="botao botao--primario" disabled={ocupado != null} onClick={aprovar}>
                {ocupado === 'aprovado' ? 'Aprovando…' : 'Confirmar aprovação'}
              </button>
              <button type="button" className="botao botao--fantasma" disabled={ocupado === 'aprovado'} onClick={voltar}>Voltar</button>
            </div>
          </>
        )}
        {modo === 'recusar' && (
          <form className="fila__recusa" onSubmit={recusar} noValidate>
            <Campo id={idMotivo} rotulo="Por que recusar" erro={erroMotivo} ajuda="O motorista lê isto no Perfil e pode tentar de novo.">
              <textarea ref={campoMotivo} id={idMotivo} className="campo__entrada campo__entrada--texto" rows={2} maxLength={300}
                placeholder="A CNH é de outra pessoa." value={motivo} onChange={(e) => setMotivo(e.target.value)}
                aria-invalid={erroMotivo ? true : undefined} aria-describedby={erroMotivo ? `${idMotivo}-erro` : `${idMotivo}-ajuda`} />
            </Campo>
            <div className="fila__acoes">
              <button type="submit" className="botao botao--perigo" disabled={ocupado != null}>{ocupado === 'recusado' ? 'Recusando…' : 'Recusar rosto'}</button>
              <button type="button" className="botao botao--fantasma" disabled={ocupado === 'recusado'} onClick={voltar}>Voltar</button>
            </div>
          </form>
        )}
        {modo === 'parado' && (
          <div className="fila__acoes">
            <button type="button" className="botao botao--secundario" disabled={ocupado === 'cnh'} onClick={() => abrir('cnh')}>{ocupado === 'cnh' ? 'Abrindo…' : 'Ver CNH'}</button>
            <button type="button" className="botao botao--secundario" disabled={ocupado === 'selfie'} onClick={() => abrir('selfie')}>{ocupado === 'selfie' ? 'Abrindo…' : 'Ver selfie'}</button>
            <button type="button" className="botao botao--primario" onClick={() => setModo('aprovar')}>Aprovar</button>
            <button type="button" className="botao botao--fantasma" onClick={() => setModo('recusar')}>Recusar</button>
          </div>
        )}
      </div>
    </li>
  )
}

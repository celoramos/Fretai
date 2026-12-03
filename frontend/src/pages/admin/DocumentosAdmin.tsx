import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { Documento, PerfilMotorista, Problema } from '../../api/tipos'
import { ouNulo, useRecurso } from '../../api/useRecurso'
import { Aviso, ErroCarga, Esqueleto, Vazio } from '../../components/ui'
import { abrirDocumento, formatoArquivo, rotuloDocumento, tamanhoArquivo } from '../../documento'
import { dataHora } from '../../formato'
import { useTitulo } from '../../useTitulo'
import { ConfirmacaoNaFila, RecusaNaFila } from './AcoesDaFila'

type Saida = 'verificado' | 'recusado'

/*
 * Fila de documentos, do mais antigo para o mais novo. As duas saídas não têm volta pela API: verificado,
 * o documento aparece para as empresas como conferido pelo Fretaí, e por isso pede confirmação (que avisa
 * quando o documento nem foi aberto); recusado, volta para o motorista com o motivo, e o motivo é o passo
 * deliberado: sem ele não se recusa.
 */
export function DocumentosAdmin() {
  useTitulo('Documentos para verificar')
  const [estado, recarregar] = useRecurso(async () => {
    const docs = await api<Documento[]>('GET', '/api/documentos/pendentes')
    const ids = [...new Set(docs.map((d) => d.motoristaId))]
    const perfis = await Promise.all(ids.map((id) => ouNulo(api<PerfilMotorista>('GET', `/api/motoristas/${id}/perfil`))))
    return { docs, perfis: Object.fromEntries(perfis.filter((p): p is PerfilMotorista => p != null).map((p) => [p.id, p])) }
  }, [])
  // Verificado ou recusado sai da fila na hora, sem recarregar a lista inteira.
  const [saidos, setSaidos] = useState<{ id: string; saida: Saida }[]>([])
  const fila = estado.fase === 'pronto' ? estado.dados.docs.filter((d) => !saidos.some((s) => s.id === d.id)) : []
  const quantos = (saida: Saida) => saidos.filter((s) => s.saida === saida).length

  return (
    <div className="fila">
      <header className="fila__cabeca">
        <h1 className="titulo-pagina">Documentos para verificar</h1>
        <p className="detalhe">Do mais antigo para o mais novo. Verificado, o documento aparece para as empresas como conferido pelo Fretaí. Recusado, volta para o motorista com o motivo.</p>
      </header>
      <div className="perfil__estado" aria-live="polite">
        {(['verificado', 'recusado'] as const).map((s) => quantos(s) > 0 && (
          <p key={s} className="perfil__ok">{quantos(s) === 1 ? `1 documento ${s}.` : `${quantos(s)} documentos ${s}s.`}</p>
        ))}
      </div>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <><Esqueleto linhas={3} /><Esqueleto linhas={3} /></>}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && fila.length === 0 && (
        <Vazio titulo="Nenhum documento esperando.">Quando um motorista enviar CNH, CRLV ou outro comprovante, ele entra aqui.</Vazio>
      )}
      {fila.length > 0 && (
        <ul className="fila__lista">
          {fila.map((d) => (
            <ItemDocumento key={d.id} doc={d} perfil={estado.fase === 'pronto' ? estado.dados.perfis[d.motoristaId] : undefined}
              aoSair={(saida) => setSaidos((v) => [...v, { id: d.id, saida }])} />
          ))}
        </ul>
      )}
    </div>
  )
}

/** O que é, de quem, quando chegou, e o que já foi verificado deste motorista. */
function DadosDoDocumento({ doc, perfil }: { doc: Documento; perfil?: PerfilMotorista }) {
  return (
    <div className="fila__dados">
      <p className="fila__titulo">{rotuloDocumento(doc.tipo)} <span className="fila__de">de {perfil?.nome ?? 'motorista sem perfil'}</span></p>
      <p className="detalhe">Enviado {dataHora(doc.criadoEm)} · {formatoArquivo(doc.contentType)}, {tamanhoArquivo(doc.tamanhoBytes)}</p>
      {perfil && (
        <p className="detalhe">
          Já verificados deste motorista: {perfil.documentosVerificados.length ? perfil.documentosVerificados.map(rotuloDocumento).join(', ') : 'nenhum'}
        </p>
      )}
    </div>
  )
}

function ItemDocumento({ doc, perfil, aoSair }: { doc: Documento; perfil?: PerfilMotorista; aoSair: (saida: Saida) => void }) {
  const [abriu, setAbriu] = useState(false)
  const [modo, setModo] = useState<'parado' | 'verificar' | 'recusar'>('parado')
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState<'abrir' | Saida | null>(null)
  const [problema, setProblema] = useState<Problema | null>(null)
  const pergunta = useRef<HTMLParagraphElement>(null)
  const campoMotivo = useRef<HTMLTextAreaElement>(null)
  // A pergunta e o motivo abrem no lugar dos botões: o foco vai para eles, para o leitor de tela ler o que mudou.
  useEffect(() => {
    if (modo === 'verificar') pergunta.current?.focus()
    if (modo === 'recusar') campoMotivo.current?.focus()
  }, [modo])

  async function abrir() {
    setOcupado('abrir')
    setProblema(null)
    try {
      await abrirDocumento(doc.id)
      setAbriu(true)
    } catch (falha) {
      setProblema(comoProblema(falha))
    } finally {
      setOcupado(null)
    }
  }

  async function verificar() {
    setOcupado('verificado')
    setProblema(null)
    try {
      await api('POST', `/api/documentos/${doc.id}/verificacao`)
      aoSair('verificado')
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
      await api('POST', `/api/documentos/${doc.id}/recusa`, { motivo: motivo.trim() })
      aoSair('recusado')
    } catch (falha) {
      setProblema(comoProblema(falha))
      setOcupado(null)
      requestAnimationFrame(() => campoMotivo.current?.focus())
    }
  }

  const voltar = () => { setModo('parado'); setProblema(null) }
  const erroMotivo = problema?.erros?.motivo
  const idMotivo = `motivo-${doc.id}`
  return (
    <li className="cartao fila__item">
      <DadosDoDocumento doc={doc} perfil={perfil} />
      <div className="fila__fim" aria-live="polite">
        {problema && !erroMotivo && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
        {modo === 'verificar' && (
          <ConfirmacaoNaFila refPergunta={pergunta} rotulo="Confirmar verificação" rotuloEnviando="Verificando…"
            ocupado={ocupado != null} confirmando={ocupado === 'verificado'} confirmar={verificar} voltar={voltar}
            pergunta={<>
              {abriu ? '' : 'Você ainda não abriu este documento. '}
              Depois de verificado, ele aparece para as empresas como conferido pelo Fretaí, e não há como desfazer por aqui.
            </>} />
        )}
        {modo === 'recusar' && (
          <RecusaNaFila idMotivo={idMotivo} refMotivo={campoMotivo} motivo={motivo} mudarMotivo={setMotivo} erro={erroMotivo}
            ajuda="O motorista lê isto junto do documento e manda outro arquivo." exemplo="Foto tremida: a placa não dá para ler."
            rotulo="Recusar documento" ocupado={ocupado != null} recusando={ocupado === 'recusado'} recusar={recusar} voltar={voltar} />
        )}
        {modo === 'parado' && (
          <div className="fila__acoes">
            <button type="button" className="botao botao--secundario" disabled={ocupado === 'abrir'} onClick={abrir}>{ocupado === 'abrir' ? 'Abrindo…' : 'Abrir'}</button>
            <button type="button" className="botao botao--primario" onClick={() => setModo('verificar')}>Verificar</button>
            <button type="button" className="botao botao--fantasma" onClick={() => setModo('recusar')}>Recusar</button>
          </div>
        )}
      </div>
    </li>
  )
}

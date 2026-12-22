import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { IdentidadePendente, Problema } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { Aviso, ErroCarga, Esqueleto, Vazio } from '../../components/ui'
import { abrirLinkTemporario } from '../../documento'
import { dataHora } from '../../formato'
import { resumoDoRosto } from '../../rosto'
import { useTitulo } from '../../useTitulo'
import { ConfirmacaoNaFila, RecusaNaFila } from './AcoesDaFila'

type Saida = 'aprovado' | 'recusado'

const porcento = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

/*
 * Todo cadastro facial passa por aqui. A máquina diz se a selfie bate com a foto da CNH; o admin abre as duas
 * fotos (cada abertura fica registrada), confere se a CNH é do dono da conta e decide. Aprovado, o motorista passa a negociar; recusado,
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
        <p className="detalhe">Do mais antigo para o mais novo. Abra as duas fotos e confira se são da mesma pessoa e se o nome e o CPF da CNH são os da conta. Aprovado, o motorista passa a negociar fretes. Recusado, ele lê o motivo e tenta de novo.</p>
      </header>
      <div className="perfil__estado" aria-live="polite">
        {(['aprovado', 'recusado'] as const).map((s) => quantos(s) > 0 && (
          <p key={s} className="perfil__ok">{quantos(s) === 1 ? `1 rosto ${s}.` : `${quantos(s)} rostos ${s}s.`}</p>
        ))}
      </div>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <><Esqueleto linhas={3} /><Esqueleto linhas={3} /></>}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && fila.length === 0 && (
        <Vazio titulo="Nenhum rosto esperando.">Quando um motorista mandar a CNH e a selfie, o cadastro entra aqui.</Vazio>
      )}
      {fila.length > 0 && (
        <ul className="fila__lista">
          {fila.map((i) => <ItemRosto key={i.id} item={i} aoSair={(saida) => setSaidos((v) => [...v, { id: i.id, saida }])} />)}
        </ul>
      )}
    </div>
  )
}

/** De quem é a conta, para comparar com a CNH, quando chegou e o que a conferência automática achou. */
function DadosDoRosto({ item }: { item: IdentidadePendente }) {
  return (
    <div className="fila__dados">
      <p className="fila__titulo">Rosto <span className="fila__de">de {item.nomeMotorista}</span></p>
      <p>CPF da conta: {item.cpfMascarado}</p>
      <p>{resumoDoRosto(item)}</p>
      <p className="detalhe">
        Enviado {dataHora(item.enviadaEm)}
        {item.similaridade != null && ` · Parecido com a CNH: ${porcento.format(Math.max(0, item.similaridade))}`}
        {' · '}Prova de vida: {porcento.format(item.confiancaVida)}
      </p>
    </div>
  )
}

function BotoesDoRosto({ ocupado, abrir, escolher }: {
  ocupado: 'cnh' | 'selfie' | Saida | null; abrir: (qual: 'cnh' | 'selfie') => void; escolher: (modo: 'aprovar' | 'recusar') => void
}) {
  return (
    <div className="fila__acoes">
      <button type="button" className="botao botao--secundario" disabled={ocupado === 'cnh'} onClick={() => abrir('cnh')}>{ocupado === 'cnh' ? 'Abrindo…' : 'Ver CNH'}</button>
      <button type="button" className="botao botao--secundario" disabled={ocupado === 'selfie'} onClick={() => abrir('selfie')}>{ocupado === 'selfie' ? 'Abrindo…' : 'Ver selfie'}</button>
      <button type="button" className="botao botao--primario" onClick={() => escolher('aprovar')}>Aprovar</button>
      <button type="button" className="botao botao--fantasma" onClick={() => escolher('recusar')}>Recusar</button>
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
      <DadosDoRosto item={item} />
      <div className="fila__fim" aria-live="polite">
        {problema && !erroMotivo && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
        {modo === 'aprovar' && (
          <ConfirmacaoNaFila refPergunta={pergunta} rotulo="Confirmar aprovação" rotuloEnviando="Aprovando…"
            ocupado={ocupado != null} confirmando={ocupado === 'aprovado'} confirmar={aprovar} voltar={voltar}
            pergunta={<>
              {naoViu ? `Você ainda não abriu ${naoViu}. ` : ''}
              Aprove só se a CNH for de {item.nomeMotorista}, CPF {item.cpfMascarado}. O motorista passa a negociar fretes e a selfie é apagada. Não há como desfazer por aqui.
            </>} />
        )}
        {modo === 'recusar' && (
          <RecusaNaFila idMotivo={idMotivo} refMotivo={campoMotivo} motivo={motivo} mudarMotivo={setMotivo} erro={erroMotivo}
            ajuda="O motorista lê isto no Perfil e pode tentar de novo." exemplo="A CNH é de outra pessoa."
            rotulo="Recusar rosto" ocupado={ocupado != null} recusando={ocupado === 'recusado'} recusar={recusar} voltar={voltar} />
        )}
        {modo === 'parado' && <BotoesDoRosto ocupado={ocupado} abrir={abrir} escolher={setModo} />}
      </div>
    </li>
  )
}

import { useEffect, useRef, useState } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { Problema, Reenvio, RepasseParado } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { Aviso, ErroCarga, Esqueleto, Vazio } from '../../components/ui'
import { dataHora, reaisCentavos, telefone } from '../../formato'
import { useTitulo } from '../../useTitulo'
import { ConfirmacaoNaFila } from './AcoesDaFila'

const PARCELA: Record<RepasseParado['parcela'], string> = {
  ADIANTAMENTO: 'Adiantamento do frete', SALDO: 'Saldo do frete', DEVOLUCAO: 'Devolução da contestação do frete', ESTADIA: 'Estadia do frete',
}
const dinheiro = (valor: number) => `R$\u00a0${reaisCentavos(valor)}`

function comoFicou({ destinatario, valor }: RepasseParado, { status, motivo }: Reenvio) {
  if (status === 'FALHOU') return `O Pix de ${dinheiro(valor)} para ${destinatario} foi recusado de novo${motivo ? ` (${motivo})` : ''}. Vão mais duas tentativas sozinhas; se nenhuma passar, ele volta para cá.`
  if (status === 'EM_ENVIO') return `O provedor de pagamento não respondeu. O Pix de ${dinheiro(valor)} para ${destinatario} sai sozinho quando ele voltar.`
  return `Pix de ${dinheiro(valor)} enviado para ${destinatario}. Se o banco devolver, ele volta para cá.`
}

/*
 * Os Pix que falharam três vezes e não saem mais sozinhos. Quase sempre é a chave: só o motorista troca, no
 * Perfil dele, e por isso a tela não mostra nem pede chave nenhuma, só diz se ela já mudou. A devolução a quem
 * contratou volta para a conta de onde o Pix saiu e não tem chave: o motivo está no provedor de pagamento.
 */
export function PixParadosAdmin() {
  useTitulo('Pix parados')
  const [estado, recarregar] = useRecurso(() => api<RepasseParado[]>('GET', '/api/admin/repasses/parados'), [])
  const [reenviados, setReenviados] = useState<{ id: string; frase: string; falhou: boolean }[]>([])
  const fila = estado.fase === 'pronto' ? estado.dados.filter((r) => !reenviados.some((s) => s.id === r.id)) : []

  return (
    <div className="fila">
      <header className="fila__cabeca">
        <h1 className="titulo-pagina">Pix parados</h1>
        <p className="detalhe">Falharam três vezes seguidas e não saem mais sozinhos, do mais antigo para o mais novo. O motorista já foi avisado para conferir a chave Pix no Perfil, e o reenvio vai para a chave que ele tiver na hora.</p>
      </header>
      <div className="perfil__estado" aria-live="polite">
        {reenviados.map((r) => <p key={r.id} className={r.falhou ? undefined : 'perfil__ok'}>{r.frase}</p>)}
      </div>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <><Esqueleto linhas={4} /><Esqueleto linhas={4} /></>}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && fila.length === 0 && (
        <Vazio titulo="Nenhum Pix parado.">Quando um adiantamento, um saldo, uma estadia ou uma devolução falhar três vezes, entra aqui.</Vazio>
      )}
      {fila.length > 0 && (
        <ul className="fila__lista">
          {fila.map((r) => (
            <ItemPix key={r.id} repasse={r} aoReenviar={(reenvio) => setReenviados((v) => [...v,
              { id: r.id, frase: comoFicou(r, reenvio), falhou: reenvio.status !== 'ENVIADO' }])} />
          ))}
        </ul>
      )}
    </div>
  )
}

function oQueConferir(r: RepasseParado) {
  if (r.parcela === 'DEVOLUCAO') return 'Volta para a conta que pagou o frete. Confira a cobrança no provedor de pagamento antes de reenviar.'
  return r.chaveTrocada ? 'O motorista já trocou a chave Pix depois da falha.' : 'A chave Pix ainda é a mesma que falhou. Fale com o motorista antes de reenviar.'
}

function paraOnde(r: RepasseParado) {
  if (r.parcela === 'DEVOLUCAO') return `O dinheiro volta para a conta de ${r.destinatario} que pagou o frete.`
  return `O Pix vai para a chave atual de ${r.destinatario}${r.chaveTrocada ? '' : ', a mesma que falhou'}.`
}

function DadosDoPix({ repasse: r }: { repasse: RepasseParado }) {
  return (
    <div className="fila__dados">
      <p className="fila__titulo">{dinheiro(r.valor)} <span className="fila__de">para {r.destinatario}</span></p>
      <p>{PARCELA[r.parcela]} {r.coleta} → {r.entrega}</p>
      <p>Motivo: {r.motivo ?? 'o provedor de pagamento não disse.'}</p>
      <p className="detalhe">{r.tentativas} tentativas, a última em {dataHora(r.ultimaTentativaEm)}</p>
      <p>{oQueConferir(r)}</p>
    </div>
  )
}

function ItemPix({ repasse: r, aoReenviar }: { repasse: RepasseParado; aoReenviar: (r: Reenvio) => void }) {
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const pergunta = useRef<HTMLParagraphElement>(null)
  // A pergunta abre no lugar dos botões: o foco vai para ela, para o leitor de tela ler o que mudou.
  useEffect(() => { if (confirmando) pergunta.current?.focus() }, [confirmando])

  async function reenviar() {
    setEnviando(true)
    setProblema(null)
    try {
      aoReenviar(await api<Reenvio>('POST', `/api/admin/repasses/${r.id}/reenvio`))
    } catch (falha) {
      setProblema(comoProblema(falha))
      setEnviando(false)
      setConfirmando(false)
    }
  }

  return (
    <li className="cartao fila__item">
      <DadosDoPix repasse={r} />
      <div className="fila__fim" aria-live="polite">
        {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
        {confirmando ? (
          <ConfirmacaoNaFila refPergunta={pergunta} rotulo={`Enviar ${dinheiro(r.valor)}`} rotuloEnviando="Enviando…" ocupado={enviando}
            confirmando={enviando} confirmar={reenviar} voltar={() => setConfirmando(false)}
            pergunta={`${paraOnde(r)} O reenvio fica registrado na trilha do frete.`} />
        ) : (
          <div className="fila__acoes">
            <button type="button" className={`botao ${r.chaveTrocada ? 'botao--primario' : 'botao--secundario'}`} onClick={() => setConfirmando(true)}>Reenviar o Pix</button>
            {r.telefone && <a className="botao botao--fantasma" href={`tel:${r.telefone}`}>Ligar para {telefone(r.telefone)}</a>}
          </div>
        )}
      </div>
    </li>
  )
}

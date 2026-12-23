import { useId, useState, type FormEvent } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { Canhoto, Frete, Pagamento, Problema, ResolucaoCanhoto } from '../../api/tipos'
import { ouNulo, useRecurso } from '../../api/useRecurso'
import { EvidenciaCanhoto } from '../../components/EvidenciaCanhoto'
import { Aviso, Campo, ErroCarga, Esqueleto, Placa, Vazio } from '../../components/ui'
import { dividirSaldo } from '../../divisao'
import { dataHora, reaisCentavos } from '../../formato'
import { useTitulo } from '../../useTitulo'

type Item = { canhoto: Canhoto; frete: Frete; pagamento: Pagamento | null }

const dinheiro = (valor: number) => `R$\u00a0${reaisCentavos(valor)}`

/*
 * Contestações abertas, da mais antiga para a mais nova. Enquanto não há decisão, o saldo do motorista
 * fica parado; a tela põe lado a lado o que foi dito (o motivo) e o que foi registrado na entrega
 * (foto, assinatura, GPS), e a decisão fica no fim, com o dinheiro que ela move escrito no botão. Se a
 * contestação procede, quem decide diz quanto do saldo vai para o motorista; o resto volta por Pix.
 */
export function ContestacoesAdmin() {
  useTitulo('Contestações')
  const [estado, recarregar] = useRecurso(async () => {
    const canhotos = await api<Canhoto[]>('GET', '/api/canhotos/contestacoes')
    return Promise.all(canhotos.map(async (canhoto): Promise<Item> => {
      const [frete, pagamento] = await Promise.all([
        api<Frete>('GET', `/api/fretes/${canhoto.freteId}`),
        ouNulo(api<Pagamento>('GET', `/api/fretes/${canhoto.freteId}/pagamento`)),
      ])
      return { canhoto, frete, pagamento }
    }))
  }, [])
  // Decidida, a contestação sai da fila na hora; a frase do que aconteceu fica no topo.
  const [decididas, setDecididas] = useState<{ freteId: string; frase: string }[]>([])
  const fila = estado.fase === 'pronto' ? estado.dados.filter((i) => !decididas.some((d) => d.freteId === i.frete.id)) : []

  return (
    <div className="fila">
      <header className="fila__cabeca">
        <h1 className="titulo-pagina">Contestações</h1>
        <p className="detalhe">Entregas contestadas esperando decisão, da mais antiga para a mais nova. Até a decisão, o saldo do motorista fica parado.</p>
      </header>
      <div className="perfil__estado" aria-live="polite">
        {decididas.map((d) => <p key={d.freteId} className="perfil__ok">{d.frase}</p>)}
      </div>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <><Esqueleto linhas={3} /><Esqueleto linhas={6} /></>}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && fila.length === 0 && (
        <Vazio titulo="Nenhuma contestação esperando decisão.">Quando quem recebeu a carga ou a empresa contestar uma entrega, ela entra aqui.</Vazio>
      )}
      {fila.length > 0 && (
        <ul className="fila__lista">
          {fila.map((item) => (
            <Contestacao key={item.canhoto.id} item={item} aoRecarregar={recarregar}
              aoDecidir={(frase) => setDecididas((d) => [...d, { freteId: item.frete.id, frase: `${rotaDe(item.frete)}: ${frase}.` }])} />
          ))}
        </ul>
      )}
    </div>
  )
}

const rotaDe = (f: Frete) => `${f.coleta.cidade} → ${f.entrega.cidade}`
const nomeDoContratante = (f: Frete) => f.empresa?.nomeFantasia ?? f.empresa?.razaoSocial ?? f.cliente?.nome ?? 'Contratante'

function rotuloDaDecisao(enviando: boolean, decisao: ResolucaoCanhoto | null) {
  return enviando ? 'Registrando…' : decisao === 'ENTREGA_CONFIRMADA' ? 'Liberar o saldo' : decisao === 'CONTESTACAO_PROCEDENTE' ? 'Dividir o saldo' : 'Registrar decisão'
}

/** Quem são as partes, o que a pessoa que recebeu escreveu e quanto está parado. */
function CabecaDaContestacao({ id, item: { canhoto, frete, pagamento }, contratante }: { id: string; item: Item; contratante: string }) {
  return (
    <section className="cartao contestacao__cabeca" aria-labelledby={`${id}-rota`}>
      <h2 id={`${id}-rota`} className="contestacao__rota">{rotaDe(frete)}</h2>
      <p className="contestacao__partes">
        <span>{contratante}</span>
        {frete.motorista && <span>motorista {frete.motorista.nome}{frete.motorista.placa && <> <Placa placa={frete.motorista.placa} /></>}</span>}
        <span>entregue {dataHora(canhoto.registradoEm)}</span>
      </p>
      <figure className="contestacao__motivo">
        <figcaption className="bloco__titulo">Motivo da contestação</figcaption>
        <blockquote>{canhoto.motivoContestacao ? `“${canhoto.motivoContestacao}”` : 'Sem motivo escrito.'}</blockquote>
      </figure>
      {pagamento && <p className="contestacao__saldo">Saldo parado: R$&nbsp;{reaisCentavos(pagamento.valorSaldo)}</p>}
    </section>
  )
}

function OpcoesDaDecisao({ id, decisao, erro, saldo, contratante, escolher }: {
  id: string; decisao: ResolucaoCanhoto | null; erro?: string; saldo: string; contratante: string; escolher: (d: ResolucaoCanhoto) => void
}) {
  return (
    <fieldset className="contestacao__opcoes" aria-describedby={erro ? `${id}-decisao-erro` : undefined}>
      <legend className="campo__rotulo">Decisão</legend>
      <label className="opcao">
        <input id={`${id}-confirmada`} type="radio" name={`${id}-decisao`} checked={decisao === 'ENTREGA_CONFIRMADA'}
          onChange={() => escolher('ENTREGA_CONFIRMADA')} aria-invalid={erro ? true : undefined} />
        <span>Entrega confirmada: {saldo} vai para o motorista.</span>
      </label>
      <label className="opcao">
        <input type="radio" name={`${id}-decisao`} checked={decisao === 'CONTESTACAO_PROCEDENTE'}
          onChange={() => escolher('CONTESTACAO_PROCEDENTE')} aria-invalid={erro ? true : undefined} />
        <span>Contestação procede: uma parte do saldo, ou ele todo, volta para {contratante}.</span>
      </label>
      {erro && <p id={`${id}-decisao-erro`} className="campo__erro">{erro}</p>}
    </fieldset>
  )
}

/** A parte do motorista é a que se digita; a de quem contratou aparece embaixo, já calculada. */
function ParteDoMotorista({ id, saldo, contratante, valor, erro, mudar }: {
  id: string; saldo: number; contratante: string; valor: string; erro?: string; mudar: (v: string) => void
}) {
  const divisao = dividirSaldo(valor, saldo)
  const ajuda = 'erro' in divisao ? `De zero a ${dinheiro(saldo)}. O resto volta para ${contratante}.`
    : `${dinheiro(divisao.motorista)} para o motorista e ${dinheiro(divisao.contratante)} de volta para ${contratante}.`
  return (
    <Campo id={`${id}-valor`} rotulo="Quanto do saldo vai para o motorista (R$)" erro={erro} ajuda={ajuda}>
      <input id={`${id}-valor`} inputMode="decimal" autoComplete="off" className="campo__entrada campo__entrada--numero contestacao__valor" value={valor}
        onChange={(e) => mudar(e.target.value)} aria-invalid={erro ? true : undefined} aria-describedby={`${id}-valor-${erro ? 'erro' : 'ajuda'}`} />
    </Campo>
  )
}

/** Sem cobrança (frete combinado por fora do Pix), não há saldo para dividir. */
function valorParaEnviar(decisao: ResolucaoCanhoto, texto: string, pagamento: Pagamento | null) {
  return decisao === 'CONTESTACAO_PROCEDENTE' && pagamento ? dividirSaldo(texto, pagamento.valorSaldo) : null
}

function comoFicou(decisao: ResolucaoCanhoto, divisao: { motorista: number; contratante: number } | null, contratante: string) {
  if (decisao === 'ENTREGA_CONFIRMADA') return 'entrega confirmada, o saldo foi liberado para o motorista'
  if (!divisao) return 'contestação procedente'
  return `contestação procedente, ${dinheiro(divisao.motorista)} para o motorista e ${dinheiro(divisao.contratante)} de volta para ${contratante}`
}

function Contestacao({ item, aoRecarregar, aoDecidir }: { item: Item; aoRecarregar: () => void; aoDecidir: (frase: string) => void }) {
  const { canhoto, frete, pagamento } = item
  const id = useId()
  const [decisao, setDecisao] = useState<ResolucaoCanhoto | null>(null)
  const [valorMotorista, setValorMotorista] = useState('')
  const [observacao, setObservacao] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const contratante = nomeDoContratante(frete)
  const saldo = pagamento ? dinheiro(pagamento.valorSaldo) : 'o saldo'

  function recusar(campo: string, erros: Record<string, string>) {
    setProblema({ title: '', detail: '', status: 400, erros })
    requestAnimationFrame(() => document.getElementById(`${id}-${campo}`)?.focus())
  }

  async function decidir(e: FormEvent) {
    e.preventDefault()
    setProblema(null)
    if (!decisao) return recusar('confirmada', { resolucao: 'Escolha uma das duas decisões.' })
    const divisao = valorParaEnviar(decisao, valorMotorista, pagamento)
    if (divisao && 'erro' in divisao) return recusar('valor', { valorMotorista: divisao.erro })
    setEnviando(true)
    try {
      await api('POST', `/api/fretes/${frete.id}/canhoto/resolucao`, {
        resolucao: decisao, valorMotorista: divisao?.motorista ?? null, observacao: observacao.trim() || null,
      })
      aoDecidir(comoFicou(decisao, divisao, contratante))
    } catch (falha) {
      setProblema(comoProblema(falha))
      setEnviando(false)
    }
  }

  const erroDecisao = problema?.erros?.resolucao
  return (
    <li className="contestacao">
      <CabecaDaContestacao id={id} item={item} contratante={contratante} />

      <EvidenciaCanhoto canhoto={canhoto} aoRecarregar={aoRecarregar}>
        <form className="contestacao__decisao" onSubmit={decidir} noValidate>
          <OpcoesDaDecisao id={id} decisao={decisao} erro={erroDecisao} saldo={saldo} contratante={contratante}
            escolher={(d) => { setDecisao(d); setProblema(null) }} />
          {decisao === 'CONTESTACAO_PROCEDENTE' && pagamento && (
            <ParteDoMotorista id={id} saldo={pagamento.valorSaldo} contratante={contratante} valor={valorMotorista}
              erro={problema?.erros?.valorMotorista} mudar={(v) => { setValorMotorista(v); setProblema(null) }} />
          )}
          <Campo id={`${id}-obs`} rotulo="O que pesou na decisão (opcional)" ajuda="Fica registrado junto com a decisão.">
            <textarea id={`${id}-obs`} className="campo__entrada campo__entrada--texto" rows={3} maxLength={500} value={observacao}
              onChange={(e) => setObservacao(e.target.value)} aria-describedby={`${id}-obs-ajuda`} />
          </Campo>
          {problema && !problema.erros && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
          <div className="contestacao__fim">
            <button type="submit" className="botao botao--primario" disabled={enviando}>
              {rotuloDaDecisao(enviando, decisao)}
            </button>
            <p className="detalhe">A decisão não tem volta por aqui.</p>
          </div>
        </form>
      </EvidenciaCanhoto>
    </li>
  )
}

import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, comoProblema } from '../../api/cliente'
import type { Canhoto, Frete, Pagamento, Problema } from '../../api/tipos'
import { ouNulo, useRecurso } from '../../api/useRecurso'
import { Assinatura } from '../../components/Assinatura'
import { CabecalhoPagina } from '../../components/CabecalhoPagina'
import { FretesDeVolta } from '../../components/FretesDeVolta'
import { GuiaDeFoto } from '../../components/Frota'
import { Aviso, ErroCarga, Esqueleto } from '../../components/ui'
import { contratante, dataHora, reais } from '../../formato'
import { useComputador } from '../../largura'
import { nomeDaPonta } from '../../ponta'
import type { Rascunho } from '../../rascunho'
import { apagarRascunho, lerRascunho } from '../../rascunhoDaEntrega'
import { useSessao } from '../../sessao'
import { useTitulo } from '../../useTitulo'
import { destinoDe, type Local, oQueFalta, useEnvioDoCanhoto, useFotoDaEntrega, useLocalDaEntrega, useRascunho } from './entrega/canhoto'

/*
 * Registrar a entrega: foto, nome de quem recebeu, assinatura e o GPS. É o que libera o saldo,
 * então a tela diz o valor e confere a distância antes de enviar, para o motorista não descobrir
 * na resposta da API que estava longe demais. O que já foi feito fica no aparelho até o envio.
 */
export function RegistrarEntrega() {
  const { id = '' } = useParams()
  const usuarioId = useSessao().conta?.usuarioId
  useTitulo('Registrar entrega')
  const [estado, recarregar] = useRecurso(async () => {
    const [frete, pagamento, rascunho] = await Promise.all([
      api<Frete>('GET', `/api/fretes/${id}`),
      ouNulo(api<Pagamento>('GET', `/api/fretes/${id}/pagamento`)),
      usuarioId ? lerRascunho(id, usuarioId) : null,
    ])
    return { frete, pagamento, rascunho }
  }, [id, usuarioId])

  if (estado.fase === 'carregando') return <div className="entrega-m">{estado.mostrarEsqueleto && <><Esqueleto linhas={2} /><Esqueleto linhas={4} /></>}</div>
  if (estado.fase === 'erro') return <div className="entrega-m"><ErroCarga problema={estado.problema} tentarDeNovo={recarregar} /></div>
  const { frete } = estado.dados
  if (frete.status !== 'EM_TRANSITO') return <ForaDeViagem freteId={frete.id} />
  return <Formulario {...estado.dados} usuarioId={usuarioId} />
}

/** Já entregue por outro aparelho, por exemplo: o rascunho daqui não serve mais. */
function ForaDeViagem({ freteId }: { freteId: string }) {
  const computador = useComputador()
  useEffect(() => void apagarRascunho(freteId), [freteId])
  return (
    <div className="entrega-m">
      <Topo computador={computador} freteId={freteId} />
      <Aviso tom="info" titulo="Este frete não está em viagem.">O canhoto é registrado com a carga em trânsito, na chegada ao destino.</Aviso>
    </div>
  )
}

const formatarDistancia = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`)
const lista = (itens: string[]) => itens.join(', ').replace(/, ([^,]*)$/, ' e $1')

/*
 * O canhoto em três partes, como no canvas: a foto, o nome e a assinatura de quem recebe, e a localização.
 * Enviar fica desabilitado e diz o que falta; depois do envio, a nota para quem contratou e mais fretes.
 */
function Formulario({ frete, pagamento, rascunho, usuarioId }: { frete: Frete; pagamento: Pagamento | null; rascunho: Rascunho | null; usuarioId: string | undefined }) {
  const computador = useComputador()
  const [problema, setProblema] = useState<Problema | null>(null)
  const { foto, preparandoFoto, escolherFoto } = useFotoDaEntrega(rascunho?.foto ?? null, setProblema)
  const [nome, setNome] = useState(rascunho?.nome ?? frete.nomeDestinatario ?? '')
  const [assinatura, setAssinatura] = useState(rascunho?.assinatura ?? null)
  const { local, registrarLocal } = useLocalDaEntrega(destinoDe(frete))
  const { longe, falta } = oQueFalta({ foto, nome, assinatura, local })
  const { enviando, canhoto, enviar } = useEnvioDoCanhoto({ freteId: frete.id, nome, foto, assinatura, local, falta, setProblema })
  const guardado = useRascunho({ freteId: frete.id, usuarioId, nome, foto, assinatura, terminou: canhoto != null })
  const { valor, quem } = saldoEQuem(frete, pagamento)

  if (canhoto) return <CanhotoEnviado computador={computador} frete={frete} canhoto={canhoto} valor={valor} quem={quem} />

  return (
    <form className="entrega-m" onSubmit={enviar} noValidate>
      <Topo computador={computador} freteId={frete.id} />
      <ParaOnde frete={frete} valor={valor} />
      {rascunho && <Aviso tom="info" titulo="Continue de onde parou.">O que você já tinha feito está aqui. A localização é conferida de novo.</Aviso>}

      <ParteFoto foto={foto} preparandoFoto={preparandoFoto} escolherFoto={escolherFoto} />

      <ParteAssinatura nome={nome} setNome={setNome} inicial={rascunho?.assinatura ?? null} setAssinatura={setAssinatura} />

      <ParteLocal local={local} longe={longe} registrarLocal={registrarLocal} />

      <FimDoCanhoto problema={problema} falta={falta} guardado={guardado} enviando={enviando} preparandoFoto={preparandoFoto} />
    </form>
  )
}

/** O saldo que a entrega libera e o primeiro nome de quem contratou. */
function saldoEQuem(frete: Frete, pagamento: Pagamento | null) {
  return {
    valor: pagamento?.valorSaldo ?? frete.valorAcordado ?? frete.valor,
    quem: frete.cliente ? frete.cliente.nome.split(' ')[0] : contratante(frete).nome,
  }
}

function Topo({ computador, freteId }: { computador: boolean; freteId: string }) {
  return computador
    ? <div className="pedido__topo"><Link to={`/motorista/fretes/${freteId}`} className="voltar">Voltar ao frete</Link><h1 className="titulo-pagina">Registrar entrega</h1></div>
    : <CabecalhoPagina titulo="Registrar entrega" voltar={`/motorista/fretes/${freteId}`} rotuloVoltar="Voltar ao frete" />
}

/** Depois do envio: o prazo de quem contratou, a nota para ele e mais fretes. */
function CanhotoEnviado({ computador, frete, canhoto, valor, quem }: {
  computador: boolean; frete: Frete; canhoto: Canhoto; valor: number | null; quem: string
}) {
  return (
    <div className="entrega-m">
      <Topo computador={computador} freteId={frete.id} />
      <section className="entrega-m__feito" role="status">
        <svg className="icone-traco entrega-m__ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        <h2>Canhoto enviado</h2>
        <p>{quem} tem até {dataHora(canhoto.contestacaoAte)} para contestar. Sem contestação, <strong>{valor != null ? `os R$ ${reais(valor)}` : 'o pagamento'} vão para sua chave Pix</strong>.</p>
      </section>
      <Nota freteId={frete.id} quem={quem} />
      <Link to="/motorista" className="botao botao--primario botao--largo">Ver mais fretes</Link>
      <FretesDeVolta frete={frete} />
    </div>
  )
}

function ParaOnde({ frete, valor }: { frete: Frete; valor: number | null }) {
  return (
    <p className="frete-c__texto">
      {nomeDaPonta(frete.entrega, frete.cliente ? 'bairro' : 'cidade')}{frete.nomeDestinatario ? ` · ${frete.nomeDestinatario}` : ''}.
      {valor != null ? ` Sem contestação em 24 h, os R$ ${reais(valor)} vão para sua chave Pix.` : ''}
    </p>
  )
}

/** A prévia é um endereço temporário do navegador, liberado quando a foto muda ou a tela fecha. */
function Previa({ foto }: { foto: Blob }) {
  const mostrar = useCallback((img: HTMLImageElement) => {
    const url = URL.createObjectURL(foto)
    img.src = url
    return () => URL.revokeObjectURL(url)
  }, [foto])
  return <img ref={mostrar} className="entrega-m__foto" alt="Foto da carga entregue" />
}

function ParteFoto({ foto, preparandoFoto, escolherFoto }: { foto: Blob | null; preparandoFoto: boolean; escolherFoto: (arquivo: File | undefined) => Promise<void> }) {
  return (
    <section className="entrega-m__parte" aria-labelledby="t-foto">
      <h2 id="t-foto">1. Foto da entrega</h2>
      {foto ? <Previa foto={foto} /> : <div className="guia-foto"><GuiaDeFoto guia="CANHOTO" /><p>A carga entregue. Se tiver nota, com o canhoto assinado inteiro na foto.</p></div>}
      <label className={`botao ${foto ? 'botao--secundario' : 'botao--primario'} botao--largo entrega-m__camera`}>
        <input type="file" accept="image/*" capture="environment" className="visualmente-oculto" onChange={(e) => { escolherFoto(e.target.files?.[0]); e.target.value = '' }} />
        {preparandoFoto ? 'Preparando a foto…' : foto ? 'Tirar outra' : 'Tirar foto'}
      </label>
      {foto && <span className="frete-m__estado frete-m__estado--garantido">Foto anexada</span>}
    </section>
  )
}

function ParteAssinatura({ nome, setNome, inicial, setAssinatura }: {
  nome: string; setNome: (n: string) => void; inicial: Blob | null; setAssinatura: (png: Blob | null) => void
}) {
  return (
    <section className="entrega-m__parte" aria-labelledby="t-assina">
      <h2 id="t-assina">2. Assinatura de quem recebe</h2>
      <div className="campo">
        <label htmlFor="nome-recebedor" className="campo__rotulo">Nome</label>
        <input id="nome-recebedor" className="campo__entrada" maxLength={100} autoComplete="off" value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <Assinatura inicial={inicial} aoMudar={setAssinatura} rotulo="Quadro para quem recebe assinar com o dedo" />
    </section>
  )
}

function ParteLocal({ local, longe, registrarLocal }: { local: Local | null; longe: boolean; registrarLocal: () => void }) {
  return (
    <section className="entrega-m__parte" aria-labelledby="t-gps">
      <h2 id="t-gps">3. Localização</h2>
      <div aria-live="polite" className="entrega-m__gps">
        {(local == null || local.fase === 'erro') && (
          <button type="button" className="botao botao--secundario botao--largo" onClick={registrarLocal}>
            {local?.fase === 'erro' ? 'Tentar de novo' : 'Registrar localização'}
          </button>
        )}
        {local?.fase === 'buscando' && <p className="frete-c__texto">Localizando…</p>}
        {local?.fase === 'erro' && <p className="frete-m__estado frete-m__estado--alerta">{local.texto}</p>}
        <EstadoDoLocal local={local} longe={longe} registrarLocal={registrarLocal} />
      </div>
    </section>
  )
}

/** Com o GPS registrado: sem coordenadas no destino, longe demais ou dentro dos 500 m. */
function EstadoDoLocal({ local, longe, registrarLocal }: { local: Local | null; longe: boolean; registrarLocal: () => void }) {
  if (local?.fase !== 'pronto') return null
  if (local.distanciaKm == null) {
    return <p className="frete-m__estado frete-m__estado--garantido">Localização registrada. O endereço de entrega não tem coordenadas, então a distância não é conferida.</p>
  }
  if (longe) {
    return (
      <>
        <p className="frete-m__estado frete-m__estado--alerta">A {formatarDistancia(local.distanciaKm)} do endereço de entrega. O canhoto só vale a até 500 m.</p>
        <button type="button" className="botao botao--secundario botao--largo" onClick={registrarLocal}>Conferir de novo</button>
      </>
    )
  }
  return (
    <p className="frete-m__estado frete-m__estado--garantido">A {formatarDistancia(local.distanciaKm)} do endereço de entrega. Dentro dos 500 m aceitos.{local.simulado ? ' (posição simulada na demonstração)' : ''}</p>
  )
}

function FimDoCanhoto({ problema, falta, guardado, enviando, preparandoFoto }: { problema: Problema | null; falta: string[]; guardado: boolean; enviando: boolean; preparandoFoto: boolean }) {
  return (
    <div className="frete-m__acoes entrega-m__fim" aria-live="polite">
      {problema && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
      <button type="submit" className="botao botao--primario botao--largo" disabled={falta.length > 0 || enviando || preparandoFoto} aria-describedby="entrega-falta">
        {enviando ? 'Enviando o canhoto…' : 'Enviar canhoto'}
      </button>
      <p id="entrega-falta" className="entrega-m__falta">{falta.length ? `Falta ${lista(falta)}.` : 'Tudo pronto.'}{guardado && falta.length > 0 && ' O resto está guardado neste aparelho.'}</p>
    </div>
  )
}

/** A nota para quem contratou: um toque na estrela envia. */
function Nota({ freteId, quem }: { freteId: string; quem: string }) {
  const [nota, setNota] = useState<number | null>(null)
  const [enviada, setEnviada] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  async function dar(n: number) {
    if (enviada) return
    setNota(n)
    setErro(null)
    try {
      await api('POST', `/api/fretes/${freteId}/avaliacoes`, { nota: n })
      setEnviada(true)
    } catch (e) {
      setErro(comoProblema(e).detail)
      setNota(null)
    }
  }
  return (
    <section className="entrega-m__nota" aria-labelledby="t-nota">
      <h3 id="t-nota">Como foi com {quem}?</h3>
      <div role="group" aria-label="Nota de 1 a 5" className="entrega-m__estrelas">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className="entrega-m__estrela" aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`} aria-pressed={nota != null && n <= nota}
            disabled={enviada} onClick={() => dar(n)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>
          </button>
        ))}
      </div>
      {enviada && <p role="status" className="frete-c__texto--menor">Obrigado! A nota aparece no perfil de {quem}.</p>}
      {erro && <p className="campo__erro" role="alert">{erro}</p>}
    </section>
  )
}

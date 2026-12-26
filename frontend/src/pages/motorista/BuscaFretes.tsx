import { useEffect, useRef, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import type { Coeficiente, ConsultaCep, FreteEncontrado, Motorista, Pagina, PerfilEmpresa, Veiculo } from '../../api/tipos'
import { ouNulo, useRecurso } from '../../api/useRecurso'
import { lerBusca, ordenar, ORDENS, RAIOS, type Ordem, type Origem } from '../../busca'
import { CabecalhoPagina } from '../../components/CabecalhoPagina'
import { CardFrete } from '../../components/CardFrete'
import { CenaVazia } from '../../components/Estrada'
import { ErroCarga, Esqueleto, Indicador, Vazio } from '../../components/ui'
import { motivoDeNenhumLevar, veiculoQueLeva } from '../../compatibilidade'
import { modeloDe } from '../../frota/veiculos'
import { Icone } from '../../icones/Icone'
import { lista } from '../../movimento'
import { comPisoDoVeiculo } from '../../piso'
import { useSessao } from '../../sessao'
import { useTitulo } from '../../useTitulo'

const ESPERA_GPS_MS = 10_000
/** A API devolve do mais perto para o mais longe: a ordem por dinheiro vale para estes, e a tela diz quando há mais. */
const QUANTOS = 50
const digitos = (s: string) => s.replace(/\D/g, '')
const comMascara = (d: string) => `${d.slice(0, 5)}-${d.slice(5)}`

type Troca = Record<string, string | null>

/** O CEP e o raio do Perfil, para a primeira busca. Sem eles (ou se a consulta falhar), a tela pergunta de onde ele sai. */
function useBase() {
  const { conta } = useSessao()
  const id = conta?.usuarioId ?? ''
  const [perfil] = useRecurso(() => api<Motorista>('GET', `/api/motoristas/${id}`).catch(() => null), [id])
  if (perfil.fase !== 'pronto') return { base: null, lendo: perfil.fase === 'carregando' }
  return { base: perfil.dados && { cep: perfil.dados.baseCep, raioKm: perfil.dados.raioInteresseKm }, lendo: false }
}

/** A busca pedida, e se já dá para fazer: "esperando" enquanto o Perfil não chega e a URL não diz de onde. */
function useBusca(params: URLSearchParams) {
  const { base, lendo } = useBase()
  const busca = lerBusca(params, base)
  const temOrigem = busca.gps || Boolean(busca.origem.cep)
  return { ...busca, temOrigem, esperando: lendo && !temOrigem }
}

export function BuscaFretes() {
  useTitulo('Fretes perto de você')
  const [params, setParams] = useSearchParams()
  const { raio, ordem, origem, gps, temOrigem, esperando } = useBusca(params)
  const deOnde = useDeOnde(origem.cep, gps)
  const [mudando, setMudando] = useState(false)
  const aberto = mudando || (!temOrigem && !esperando)
  const mudar = useRef<HTMLButtonElement>(null)
  const estavaAberto = useRef(aberto)
  // Escolheu, o painel fecha e some com o botão tocado: o foco volta para "Mudar".
  useEffect(() => {
    if (estavaAberto.current && !aberto) mudar.current?.focus()
    estavaAberto.current = aberto
  }, [aberto])

  function trocar(novos: Troca, opcoes?: { replace: boolean }) {
    setParams((antes) => {
      const p = new URLSearchParams(antes)
      for (const [k, v] of Object.entries(novos)) {
        if (v == null) p.delete(k)
        else p.set(k, v)
      }
      return p
    }, opcoes)
  }
  const mudarLocal = (novos: Troca) => { trocar(novos); setMudando(false) }

  return (
    <div className="busca-m">
      <CabecalhoPagina titulo={temOrigem ? <><span className="visualmente-oculto">Fretes </span>Até {raio} km {deOnde}</> : <SemOrigem esperando={esperando} />}>
        {temOrigem && (
          <button ref={mudar} type="button" className="botao botao--fantasma busca-m__mudar" aria-expanded={aberto} aria-controls="busca-local" onClick={() => setMudando(!mudando)}>
            {aberto ? 'Fechar' : 'Mudar'}
          </button>
        )}
      </CabecalhoPagina>
      {aberto && <MudarLocal raio={raio} cep={origem.cep} aoMudar={mudarLocal} />}
      {temOrigem && (
        <>
          <OrdemDaLista ordem={ordem} aoEscolher={(o) => trocar({ ordem: o }, { replace: true })} />
          <Resultados raio={raio} origem={origem} ordem={ordem} aoAumentar={raio < 50 ? () => trocar({ raio: String(RAIOS[RAIOS.indexOf(raio) + 1]) }) : undefined} />
        </>
      )}
      {!temOrigem && <PedirOrigem esperando={esperando} />}
    </div>
  )
}

const SemOrigem = ({ esperando }: { esperando: boolean }) => (esperando ? 'Fretes perto de você' : 'De onde você sai?')

function PedirOrigem({ esperando }: { esperando: boolean }) {
  if (esperando) return <div className="busca-m__lista lista-cards--reserva" />
  return <Vazio titulo="Diga de onde você sai." cena={<CenaVazia coleta="doca" />}>Com o CEP ou o GPS do celular, a lista mostra os fretes perto de você.</Vazio>
}

/** "de Campinas" pelo CEP, "de você" pelo GPS; enquanto a cidade não chega, "do CEP 13069-380". */
function useDeOnde(cep: string, gps: boolean) {
  const d = digitos(cep)
  const [lugar] = useRecurso(() => (!gps && d.length === 8 ? ouNulo(api<ConsultaCep>('GET', `/api/enderecos/cep/${comMascara(d)}`)) : Promise.resolve(null)), [d, gps])
  if (gps) return 'de você'
  if (lugar.fase === 'pronto' && lugar.dados) return `de ${lugar.dados.cidade}`
  return `do CEP ${d.length === 8 ? comMascara(d) : cep}`
}

function OrdemDaLista({ ordem, aoEscolher }: { ordem: Ordem; aoEscolher: (o: Ordem) => void }) {
  return (
    <div className="abas busca-m__ordem" role="group" aria-label="Ordem da lista">
      {ORDENS.map((o) => (
        <button key={o.id} type="button" className="abas__aba" aria-pressed={ordem === o.id} onClick={() => aoEscolher(o.id)}>
          {ordem === o.id && <Indicador id="ordem-da-busca" forma="linha" />}
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

/** Raio, CEP ou GPS. Cada escolha já refaz a busca e fecha o painel. */
function MudarLocal({ raio, cep, aoMudar }: { raio: number; cep: string; aoMudar: (novos: Troca) => void }) {
  const [gps, setGps] = useState<'parado' | 'localizando' | 'sem-acesso'>('parado')
  const desistir = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(desistir.current), [])

  // O pedido de posição desiste em 10 s, mesmo se a pessoa nunca responder à pergunta do navegador.
  function usarGps() {
    if (!navigator.geolocation) return setGps('sem-acesso')
    setGps('localizando')
    let respondeu = false
    const semAcesso = () => { respondeu = true; window.clearTimeout(desistir.current); setGps('sem-acesso') }
    window.clearTimeout(desistir.current)
    desistir.current = window.setTimeout(() => { if (!respondeu) semAcesso() }, ESPERA_GPS_MS)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        respondeu = true
        window.clearTimeout(desistir.current)
        aoMudar({ lat: coords.latitude.toFixed(5), lng: coords.longitude.toFixed(5), cep: null })
      },
      semAcesso,
      { timeout: ESPERA_GPS_MS },
    )
  }

  return (
    <div id="busca-local" className="busca-m__painel">
      <div className="busca-m__raios" role="group" aria-label="Raio da busca">
        {RAIOS.map((r) => (
          <button key={r} type="button" className="busca-m__raio" aria-pressed={raio === r} onClick={() => aoMudar({ raio: String(r) })}>{r} km</button>
        ))}
      </div>
      <BuscaCep inicial={cep} aoBuscar={(c) => aoMudar({ cep: c, lat: null, lng: null })} />
      <button type="button" className="botao botao--secundario" onClick={usarGps} disabled={gps === 'localizando'}>
        <Icone nome="localizar" />
        {gps === 'localizando' ? 'Localizando…' : 'Usar a localização do celular'}
      </button>
      <p className="busca-m__aviso" aria-live="polite">{gps === 'sem-acesso' && 'Sem acesso à localização. Busque pelo CEP.'}</p>
    </div>
  )
}

function BuscaCep({ inicial, aoBuscar }: { inicial: string; aoBuscar: (cep: string) => void }) {
  const [texto, setTexto] = useState(inicial)
  const [erro, setErro] = useState(false)
  function enviar(e: FormEvent) {
    e.preventDefault()
    const d = digitos(texto)
    if (d.length !== 8) return setErro(true)
    setErro(false)
    aoBuscar(comMascara(d))
  }
  return (
    <form className="busca-m__cep" onSubmit={enviar} noValidate>
      <div className="campo">
        <label htmlFor="cep-origem" className="campo__rotulo">CEP de onde buscar</label>
        <input id="cep-origem" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" className="campo__entrada campo__entrada--cep"
          value={texto} onChange={(e) => setTexto(e.target.value)} aria-invalid={erro || undefined} aria-describedby={erro ? 'cep-origem-erro' : undefined} />
      </div>
      <button type="submit" className="botao botao--primario">Buscar</button>
      {erro && <p id="cep-origem-erro" className="campo__erro" role="alert">Digite os 8 números do CEP.</p>}
    </form>
  )
}

/** Reputação: uma consulta por empresa distinta, depois da lista e sem segurar nem derrubar ela. */
function usePerfis(achados: FreteEncontrado[]) {
  const ids = [...new Set(achados.map((a) => a.frete.empresa?.id).filter((x): x is string => Boolean(x)))].sort()
  const [perfis] = useRecurso(() => Promise.all(ids.map((id) => api<PerfilEmpresa>('GET', `/api/empresas/${id}/perfil`).catch(() => null))), [ids.join()])
  return new Map(perfis.fase === 'pronto' ? perfis.dados.filter((p) => p != null).map((p) => [p.id, p]) : [])
}

function Resultados({ raio, origem: { cep, lat, lng }, ordem, aoAumentar }: { raio: number; origem: Origem; ordem: Ordem; aoAumentar?: () => void }) {
  const { conta } = useSessao()
  const motoristaId = conta?.usuarioId ?? ''
  // Os veículos do motorista decidem qual frete fica apagado. Sem eles, nenhum fica.
  const [veiculos] = useRecurso(() => ouNulo(api<Veiculo[]>('GET', `/api/motoristas/${motoristaId}/veiculos`)).catch(() => null), [motoristaId])
  const meus = veiculos.fase === 'pronto' ? veiculos.dados : null
  const [tabela] = useRecurso(() => api<Coeficiente[]>('GET', '/api/piso-antt').catch(() => null), [])
  const [estado, recarregar] = useRecurso(() => {
    const q = new URLSearchParams({ raioKm: String(raio), size: String(QUANTOS) })
    if (lat && lng) { q.set('origemLat', lat); q.set('origemLng', lng) } else q.set('origemCep', cep)
    return api<Pagina<FreteEncontrado>>('GET', `/api/fretes/busca?${q}`)
  }, [raio, cep, lat, lng])

  if (estado.fase === 'carregando') {
    return <div className="busca-m__lista lista-cards--reserva">{estado.mostrarEsqueleto && [0, 1, 2, 3].map((i) => <Esqueleto key={i} linhas={4} />)}</div>
  }
  if (estado.fase === 'erro') return <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />
  const { content, page } = estado.dados
  if (content.length === 0) {
    const meu = meus?.[0]
    return (
      <Vazio titulo={`Nenhum frete em ${raio} km agora.`} cena={<CenaVazia coleta="doca" modelo={meu && modeloDe(meu)} posicao={0.5} />}
        acao={aoAumentar && <button type="button" className="botao botao--primario" onClick={aoAumentar}>Aumentar o raio</button>}>
        {aoAumentar ? 'Aumente o raio ou volte mais tarde: frete novo entra o dia todo.' : 'Volte mais tarde: frete novo entra o dia todo.'}
      </Vazio>
    )
  }
  const comPiso = content.map((a) => ({ ...a, frete: comPisoDoVeiculo(a.frete, veiculoQueLeva(a.frete, meus), tabela.fase === 'pronto' ? tabela.dados : null) }))
  return <Lista achados={comPiso} total={page.totalElements} ordem={ordem} meus={meus} />
}

/** A ordem da lista, como o leitor de tela diz. */
const EM_ORDEM: Record<Ordem, string> = { km: 'maior R$ por km primeiro', valor: 'maior valor primeiro', perto: 'mais perto primeiro' }

function Lista({ achados, total, ordem, meus }: { achados: FreteEncontrado[]; total: number; ordem: Ordem; meus: Veiculo[] | null }) {
  const perfis = usePerfis(achados)
  const maiorKm = Math.max(...achados.map((a) => a.frete.distanciaKm ?? 0))
  const emOrdem = ordenar(achados, ordem, (f) => motivoDeNenhumLevar(f, meus) == null)
  return (
    <>
      <p className="visualmente-oculto" role="status">{achados.length === 1 ? '1 frete' : `${achados.length} fretes`}, {EM_ORDEM[ordem]}</p>
      <motion.div className="busca-m__lista" variants={lista} initial="oculta" animate="visivel">
        {emOrdem.map((a) => (
          <CardFrete key={a.frete.id} achado={a} maiorKm={maiorKm} perfil={perfis.get(a.frete.empresa?.id ?? '')}
            naoLeva={motivoDeNenhumLevar(a.frete, meus)} meuVeiculo={veiculoQueLeva(a.frete, meus)} />
        ))}
      </motion.div>
      {total > achados.length && <p className="busca-m__resumo">Estes são os {achados.length} mais perto, de {total}. Diminua o raio para ver só os de perto.</p>}
    </>
  )
}

import { Link, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import type { Coeficiente, Contato, FotoCarga, Frete, EventoFrete, Pagamento, Pagina, PerfilEmpresa, Proposta, Conta, Veiculo } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { exigenciaDoFrete, tituloDoFrete, veiculoQueLeva } from '../../compatibilidade'
import { Avaliar } from '../../components/Avaliar'
import { SobraDaViagem } from '../../components/SobraDaViagem'
import { CabecalhoPagina } from '../../components/CabecalhoPagina'
import { Reputacao } from '../../components/CardFrete'
import { ChipPiso, Valor } from '../../components/Dinheiro'
import { DocumentosDoMotorista } from '../../components/Documentos'
import { Estrada } from '../../components/Estrada'
import { FretesDeVolta } from '../../components/FretesDeVolta'
import { Ocorrencias } from '../../components/Ocorrencias'
import { Aviso, ErroCarga, Esqueleto } from '../../components/ui'
import { carga, contar, contratante, faixaDoPeso, paraDigitar, porKm, reais } from '../../formato'
import { type Modelo, modeloDe } from '../../frota/veiculos'
import { useComputador } from '../../largura'
import { aoAceitar, type Impedimento, respostaDaProposta } from '../../negociacao'
import { comPisoDoVeiculo } from '../../piso'
import { useSessao } from '../../sessao'
import { useTitulo } from '../../useTitulo'
import { Acoes } from './frete/Acoes'
import { buscarImpedimento, nomeCurto, talvez } from './frete/dados'
import { Desistir, Situacao } from './frete/Situacao'
import { useViagem } from './frete/viagem'

/*
 * O frete visto pelo motorista: a estrada, uma frase com o que está acontecendo, para onde ir e com quem falar, e
 * depois o valor, o que vai (com as fotos) e quem contratou. Preso embaixo (ao lado, no computador), só o próximo
 * passo. Endereço completo, quem recebe e o WhatsApp só depois de fechar.
 */
export function FreteMotorista() {
  const { id = '' } = useParams()
  const { conta } = useSessao()
  const [estado, recarregar] = useRecurso(() => carregar(id, conta?.usuarioId), [id, conta?.usuarioId])

  useTitulo(estado.fase === 'pronto' ? tituloDoFrete(estado.dados.frete) : 'Frete')

  if (estado.fase === 'carregando') return <div className="frete-m">{estado.mostrarEsqueleto && <><Esqueleto linhas={2} /><Esqueleto linhas={5} /></>}</div>
  if (estado.fase === 'erro') return <div className="frete-m">{estado.problema.status === 404 ? <SaiuDoAr /> : <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}</div>

  return <FreteCarregado dados={estado.dados} conta={conta} aoMudar={recarregar} />
}

/** A API só mostra o frete fechado ou cancelado a quem participou dele: para os outros, o link antigo ou a lista parada dá 404. */
function SaiuDoAr() {
  return (
    <Aviso tom="info" titulo="Este frete saiu da lista." acao={<Link to="/motorista" className="botao botao--primario">Ver outros fretes</Link>}>
      Ele fechou com outro motorista ou foi cancelado.
    </Aviso>
  )
}

function FreteCarregado({ dados, conta, aoMudar }: { dados: Awaited<ReturnType<typeof carregar>>; conta: Conta | null; aoMudar: () => void }) {
  const computador = useComputador()
  const { frete, eventos, perfil, minha, fotos, meuVeiculo } = dados
  const { meu, aberto, fechado, valor } = vistaDoFrete(frete, conta?.usuarioId)
  const viagem = useViagem(dados, meu, aoMudar)
  const quem = contratante(frete)
  const titulo = tituloDoFrete(frete)

  return (
    <div className="frete-m">
      <TopoDoFrete computador={computador} meu={meu} titulo={titulo} />

      <div className="frete-m__colunas">
        <div className="frete-m__corpo">
          <BlocoRota frete={frete} eventos={eventos} pagamento={viagem.pagamento} veiculo={meuVeiculo} participa={meu || aberto} />
          <Situacao dados={dados} meu={meu} aberto={aberto} viagem={viagem} />
          <BlocoValor frete={frete} valor={valor} quem={quem} aberto={aberto} />
          <BlocoCarga frete={frete} fotos={fotos} />
          <BlocoQuem frete={frete} perfil={perfil} quem={quem} />
          <AvaliacaoDoFrete frete={frete} meu={meu} quem={quem} />
          <SeusDocumentos frete={frete} conta={conta} meu={meu} minha={minha} quem={quem} />

          {fechado && <Ocorrencias frete={frete} souMotorista />}
          {meu && ['EM_TRANSITO', 'ENTREGUE', 'PAGO'].includes(frete.status) && <FretesDeVolta frete={frete} />}
          {meu && frete.status === 'ACEITO' && !viagem.desistencia.desistiu && <Desistir frete={frete} viagem={viagem} />}
        </div>

        <Acoes dados={dados} aberto={aberto} viagem={viagem} aoMudar={aoMudar} />
      </div>
    </div>
  )
}

const naVitrine = (frete: Frete) => frete.status === 'PUBLICADO' || frete.status === 'PROPOSTA_ENVIADA'

async function carregar(id: string, usuarioId: string | undefined) {
  const frete = await api<Frete>('GET', `/api/fretes/${id}`)
  const [eventos, pagamento, perfil, minhas, fotos, contato, paraNegociar] = await Promise.all([
    talvez(api<EventoFrete[]>('GET', `/api/fretes/${id}/eventos`)),
    talvez(api<Pagamento>('GET', `/api/fretes/${id}/pagamento`)),
    frete.empresa ? talvez(api<PerfilEmpresa>('GET', `/api/empresas/${frete.empresa.id}/perfil`)) : null,
    talvez(api<Pagina<Proposta>>('GET', '/api/propostas/minhas?size=100')),
    talvez(api<FotoCarga[]>('GET', `/api/fretes/${id}/fotos`)),
    // Falhou o contato, o frete abre do mesmo jeito, só sem o botão de conversar.
    vistaDoFrete(frete, usuarioId).fechado ? api<Contato>('GET', `/api/fretes/${id}/contato`).catch(() => null) : null,
    usuarioId && naVitrine(frete) ? oQuePrecisaParaNegociar(frete, usuarioId) : { frete, impedimento: null, meuVeiculo: null },
  ])
  // A que ainda espera resposta entra no lugar de negociar de novo; a recusada vira a frase da situação.
  const { minha, recusada } = respostaDaProposta(minhas?.content, id)
  return { ...paraNegociar, eventos: eventos ?? [], pagamento, perfil, minha, recusada, fotos: fotos ?? [], contato }
}

/** Só na vitrine: o que falta para propor, o veículo deste motorista que serve (a estrada mostra) e o frete com o piso dele. */
async function oQuePrecisaParaNegociar(frete: Frete, usuarioId: string): Promise<{ frete: Frete; impedimento: Impedimento | null; meuVeiculo: Modelo | null }> {
  const [impedimento, veiculos, tabela] = await Promise.all([
    buscarImpedimento(frete, usuarioId),
    talvez(api<Veiculo[]>('GET', `/api/motoristas/${usuarioId}/veiculos`)),
    frete.preco?.pisoMinimo != null ? talvez(api<Coeficiente[]>('GET', '/api/piso-antt')) : null,
  ])
  const serve = veiculoQueLeva(frete, veiculos)
  return { frete: comPisoDoVeiculo(frete, serve, tabela), impedimento, meuVeiculo: serve ? modeloDe(serve) : null }
}

type Quem = ReturnType<typeof contratante>

/** O que muda a tela: se o frete é deste motorista, se ainda está aberto, se já fechou com ele e o valor. */
function vistaDoFrete(frete: Frete, usuarioId: string | undefined) {
  const meu = frete.motorista?.id === usuarioId
  return {
    meu,
    aberto: naVitrine(frete),
    fechado: meu && ['ACEITO', 'EM_TRANSITO', 'ENTREGUE'].includes(frete.status),
    valor: frete.valorAcordado ?? frete.valorTotal ?? frete.valor,
  }
}

function TopoDoFrete({ computador, meu, titulo }: { computador: boolean; meu: boolean; titulo: string }) {
  return computador
    ? <div className="pedido__topo"><Link to={meu ? '/motorista/meus-fretes' : '/motorista'} className="voltar">{meu ? 'Meus fretes' : 'Fretes perto'}</Link><h1 className="titulo-pagina">{titulo}</h1></div>
    : <CabecalhoPagina titulo={titulo} voltar={meu ? '/motorista/meus-fretes' : '/motorista'} />
}

/** A estrada, com o caminhão deste motorista enquanto o frete está na vitrine, se algum dele servir. */
function BlocoRota({ frete, eventos, pagamento, veiculo, participa }: { frete: Frete; eventos: EventoFrete[]; pagamento: Pagamento | null; veiculo: Modelo | null; participa: boolean }) {
  const diaDiferente = frete.feriado ? `A coleta cai num feriado${frete.nomeFeriado ? ` (${frete.nomeFeriado})` : ''}.` : frete.domingo ? 'A coleta cai num domingo.' : null
  return (
    <div className="frete-m__rota">
      <Estrada frete={frete} eventos={eventos} pagamento={pagamento} visao="motorista" veiculo={veiculo} soRota={!participa} />
      {diaDiferente && <p className="frete-m__quando">{diaDiferente}</p>}
    </div>
  )
}

function BlocoValor({ frete, valor, quem, aberto }: { frete: Frete; valor: number | null; quem: Quem; aberto: boolean }) {
  const fechado = valor != null && !frete.valorACombinar
  return (
    <section className="frete-m__bloco" aria-label="Valor">
      <ValorDoFrete frete={frete} valor={valor} quem={quem} />
      <ChipPiso preco={frete.preco} valor={valor} />
      {aberto && <p className="frete-c__texto--menor">Quando vocês fecham, {quem.quem} paga por Pix. {fechado ? `O dinheiro fica guardado. ${aoAceitar(valor, frete.adiantamentoAnunciado)}` : 'O dinheiro fica guardado até você sair com a carga e entregar.'}</p>}
      {!(frete.valorACombinar && !frete.valorAcordado) && <SobraDaViagem valor={valor} distanciaKm={frete.distanciaKm} />}
      <LinkDaCalculadora frete={frete} valor={valor} />
      {frete.preco?.acimaDaMedia && (
        <Aviso tom="alerta" titulo="Valor muito acima da média desta rota.">Golpe comum: valor alto para atrair motorista. Confira {quem.quem} antes de carregar.</Aviso>
      )}
    </section>
  )
}

function ValorDoFrete({ frete, valor, quem }: { frete: Frete; valor: number | null; quem: Quem }) {
  if (valor == null || (frete.valorACombinar && !frete.valorAcordado)) return <p className="card-frete__combinar">A combinar</p>
  return (
    <div className="frete-m__numeros">
      <Valor valor={valor} tamanho="grande" />
      <span className="frete-m__de">{frete.valorAcordado ? 'valor fechado' : `oferta ${frete.cliente ? 'de quem pediu' : `d${quem.quem}`}`}</span>
      {frete.distanciaKm ? <span className="card-frete__porkm">R$&nbsp;{porKm(valor, frete.distanciaKm)}/km</span> : null}
    </div>
  )
}

/** A calculadora já preenchida com a distância, o valor, a carga e os eixos deste frete. */
function LinkDaCalculadora({ frete, valor }: { frete: Frete; valor: number | null }) {
  if (frete.distanciaKm == null) return null
  return (
    <Link className="frete-m__conta" to={`/motorista/calculadora?${new URLSearchParams(Object.entries({
      km: paraDigitar(frete.distanciaKm), valor: valor != null ? reais(valor) : '', carga: frete.tipoCargaAntt ?? '',
      eixos: frete.preco?.eixosConsiderados != null ? String(frete.preco.eixosConsiderados) : '',
    }).filter(([, v]) => v))}`}>Esse frete paga a viagem? Fazer a conta</Link>
  )
}

/** Peso, caminhão, tipo de carga e exigências, numa linha. */
function detalhesDaCarga(frete: Frete) {
  return [frete.pesoKg != null ? faixaDoPeso(frete.pesoKg) : null, exigenciaDoFrete(frete).toLowerCase(), frete.tipoCargaAntt ? carga(frete.tipoCargaAntt) : null,
    frete.exigeRastreador ? 'rastreador obrigatório' : null, frete.exigirRostoNaSaida ? 'pede rosto na saída' : null].filter(Boolean).join(' · ')
}

function BlocoCarga({ frete, fotos }: { frete: Frete; fotos: FotoCarga[] }) {
  return (
    <section className="frete-m__bloco" aria-labelledby="t-carga">
      <h2 id="t-carga">O que vai</h2>
      {frete.descricaoCarga && <p>{frete.descricaoCarga}{frete.especieCarga ? ` · ${frete.especieCarga}` : ''}</p>}
      <p className="frete-c__texto--menor">
        {detalhesDaCarga(frete)}
      </p>
      {fotos.length > 0 && (
        <ul className="frete-m__fotos" aria-label="Fotos da carga">
          {fotos.map((f, i) => <li key={f.id}><a href={f.url} target="_blank" rel="noreferrer"><img src={f.url} alt={`Foto ${i + 1} da carga`} /></a></li>)}
        </ul>
      )}
    </section>
  )
}

function BlocoQuem({ frete, perfil, quem }: { frete: Frete; perfil: PerfilEmpresa | null; quem: Quem }) {
  return (
    <section className="frete-m__bloco" aria-labelledby="t-quem">
      <h2 id="t-quem">{frete.cliente ? 'Cliente' : frete.publicadoPorAgenciador ? 'Agenciador' : 'Empresa'}</h2>
      {frete.cliente
        ? <p>{abreviado(frete.cliente.nome)} · pessoa física</p>
        : <Reputacao nome={quem.nome} perfil={perfil ?? undefined} />}
      {frete.empresa && frete.empresa.razaoSocial !== quem.nome && <p className="frete-c__texto--menor">Razão social: {frete.empresa.razaoSocial}</p>}
      {perfil && <p className="frete-c__texto--menor">Na plataforma desde {new Date(perfil.naPlataformaDesde).getFullYear()} · {contar(perfil.fretesConcluidos, 'frete concluído', 'fretes concluídos')}</p>}
    </section>
  )
}

function AvaliacaoDoFrete({ frete, meu, quem }: { frete: Frete; meu: boolean; quem: Quem }) {
  if (!meu || (frete.status !== 'ENTREGUE' && frete.status !== 'PAGO')) return null
  return (
    <section className="frete-m__bloco" aria-labelledby="t-avaliacao">
      <h2 id="t-avaliacao">Como foi com {nomeCurto(frete)}?</h2>
      <Avaliar freteId={frete.id} lado="MOTORISTA" nomeAvaliado={quem.nome} perguntaNoTitulo />
    </section>
  )
}

/** CNH e CRLV para quem contratou: com proposta enviada ou com o frete fechado e antes da entrega. */
function SeusDocumentos({ frete, conta, meu, minha, quem }: { frete: Frete; conta: Conta | null; meu: boolean; minha: Proposta | null; quem: Quem }) {
  if (!conta || !(minha || (meu && (frete.status === 'ACEITO' || frete.status === 'EM_TRANSITO')))) return null
  return (
    <section className="frete-m__bloco" aria-labelledby="t-documentos">
      <h2 id="t-documentos">Seus documentos para {quem.nome}</h2>
      <DocumentosDoMotorista freteId={frete.id} motoristaId={conta.usuarioId} />
    </section>
  )
}

/** "Juliana M.": o motorista vê o primeiro nome e a inicial do sobrenome antes do endereço. */
function abreviado(nome: string) {
  const partes = nome.trim().split(/\s+/)
  return partes.length > 1 ? `${partes[0]} ${partes[partes.length - 1][0]}.` : partes[0]
}

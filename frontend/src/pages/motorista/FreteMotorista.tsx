import { Link, useParams } from 'react-router-dom'
import { api } from '../../api/cliente'
import type { Contato, EventoFrete, FotoCarga, Frete, Pagamento, Pagina, PerfilEmpresa, Proposta } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { exigenciaDoFrete, tituloDoFrete } from '../../compatibilidade'
import { Avaliar } from '../../components/Avaliar'
import { CabecalhoPagina } from '../../components/CabecalhoPagina'
import { Reputacao } from '../../components/CardFrete'
import { ChipPiso, Valor } from '../../components/Dinheiro'
import { DocumentosDoMotorista } from '../../components/Documentos'
import { FretesDeVolta } from '../../components/FretesDeVolta'
import { RotaLinha } from '../../components/RotaLinha'
import { Aviso, ErroCarga, Esqueleto, Marcos } from '../../components/ui'
import { carga, contar, contratante, diaDaSemana, faixaDoPeso, maiuscula, porKm } from '../../formato'
import { useComputador } from '../../largura'
import { useSessao } from '../../sessao'
import { useTitulo } from '../../useTitulo'
import { linkWhatsApp } from '../../whatsapp'
import { Acoes } from './frete/Acoes'
import { nomeCurto, talvez } from './frete/dados'

/*
 * O frete visto pelo motorista, como no canvas: rota, valor, o que vai (com as fotos) e quem contratou em
 * cima; embaixo (ao lado, no computador) o que fazer agora: aceitar ou propor, esperar o Pix, sair,
 * registrar a entrega ou desistir. Endereço completo, quem recebe e o WhatsApp só depois de fechar.
 */
export function FreteMotorista() {
  const { id = '' } = useParams()
  const { tokens } = useSessao()
  const computador = useComputador()
  const [estado, recarregar] = useRecurso(async () => {
    const frete = await api<Frete>('GET', `/api/fretes/${id}`)
    const [eventos, pagamento, perfil, minhas, fotos] = await Promise.all([
      talvez(api<EventoFrete[]>('GET', `/api/fretes/${id}/eventos`)),
      talvez(api<Pagamento>('GET', `/api/fretes/${id}/pagamento`)),
      frete.empresa ? talvez(api<PerfilEmpresa>('GET', `/api/empresas/${frete.empresa.id}/perfil`)) : null,
      talvez(api<Pagina<Proposta>>('GET', '/api/propostas/minhas?size=100')),
      talvez(api<FotoCarga[]>('GET', `/api/fretes/${id}/fotos`)),
    ])
    // A proposta que este motorista mandou e quem contratou ainda não respondeu: no lugar de negociar de novo.
    const minha = minhas?.content.find((p) => p.freteId === id && p.status === 'ENVIADA') ?? null
    return { frete, eventos: eventos ?? [], pagamento, perfil, minha, fotos: fotos ?? [] }
  }, [id])

  useTitulo(estado.fase === 'pronto' ? tituloDoFrete(estado.dados.frete) : 'Frete')

  if (estado.fase === 'carregando') return <div className="frete-m">{estado.mostrarEsqueleto && <><Esqueleto linhas={2} /><Esqueleto linhas={5} /></>}</div>
  if (estado.fase === 'erro') return <div className="frete-m"><ErroCarga problema={estado.problema} tentarDeNovo={recarregar} /></div>

  const { frete, eventos, perfil, minha, fotos } = estado.dados
  const meu = frete.motorista?.id === tokens?.usuarioId
  const aberto = frete.status === 'PUBLICADO' || frete.status === 'PROPOSTA_ENVIADA'
  const fechado = meu && ['ACEITO', 'EM_TRANSITO', 'ENTREGUE'].includes(frete.status)
  const valor = frete.valorAcordado ?? frete.valorTotal ?? frete.valor
  const quem = contratante(frete)
  const titulo = tituloDoFrete(frete)

  return (
    <div className="frete-m">
      {computador
        ? <div className="pedido__topo"><Link to={meu ? '/motorista/meus-fretes' : '/motorista'} className="voltar">{meu ? 'Meus fretes' : 'Fretes perto'}</Link><h1 className="titulo-pagina">{titulo}</h1></div>
        : <CabecalhoPagina titulo={titulo} voltar={meu ? '/motorista/meus-fretes' : '/motorista'} />}

      <div className="frete-m__colunas">
        <div className="frete-m__corpo">
          <section className="frete-m__bloco" aria-label="Rota">
            <RotaLinha coleta={frete.coleta} entrega={frete.entrega} distanciaKm={frete.distanciaKm} estimada={frete.distanciaEstimada} grande />
            <p className="frete-m__quando">
              {maiuscula(diaDaSemana(frete.dataColeta))}
              {frete.feriado ? ` · feriado${frete.nomeFeriado ? ` (${frete.nomeFeriado})` : ''}` : ''}{frete.domingo ? ' · domingo' : ''}
            </p>
          </section>

          <section className="frete-m__bloco" aria-label="Valor">
            {valor == null || (frete.valorACombinar && !frete.valorAcordado) ? (
              <p className="card-frete__combinar">A combinar</p>
            ) : (
              <div className="frete-m__numeros">
                <Valor valor={valor} tamanho="grande" />
                <span className="frete-m__de">{frete.valorAcordado ? 'valor fechado' : `oferta ${frete.cliente ? 'de quem pediu' : `d${quem.quem}`}`}</span>
                {frete.distanciaKm ? <span className="card-frete__porkm">R$&nbsp;{porKm(valor, frete.distanciaKm)}/km</span> : null}
              </div>
            )}
            <ChipPiso preco={frete.preco} valor={valor} />
            {aberto && <p className="frete-c__texto--menor">Quando vocês fecham, {quem.quem} paga por Pix. O dinheiro fica guardado e vai para você depois da entrega confirmada.</p>}
            {frete.distanciaKm != null && (
              <Link className="frete-m__conta" to={`/motorista/calculadora?${new URLSearchParams(Object.entries({
                km: String(frete.distanciaKm), valor: valor != null ? String(valor) : '', carga: frete.tipoCargaAntt ?? '',
                eixos: frete.preco?.eixosConsiderados != null ? String(frete.preco.eixosConsiderados) : '',
              }).filter(([, v]) => v))}`}>Esse frete paga a viagem? Fazer a conta</Link>
            )}
            {frete.preco?.acimaDaMedia && (
              <Aviso tom="alerta" titulo="Valor muito acima da média desta rota.">Golpe comum: valor alto para atrair motorista. Confira {quem.quem} antes de carregar.</Aviso>
            )}
          </section>

          <section className="frete-m__bloco" aria-labelledby="t-carga">
            <h2 id="t-carga">O que vai</h2>
            {frete.descricaoCarga && <p>{frete.descricaoCarga}{frete.especieCarga ? ` · ${frete.especieCarga}` : ''}</p>}
            <p className="frete-c__texto--menor">
              {[frete.pesoKg != null ? faixaDoPeso(frete.pesoKg) : null, exigenciaDoFrete(frete).toLowerCase(), frete.tipoCargaAntt ? carga(frete.tipoCargaAntt) : null,
                frete.exigeRastreador ? 'rastreador obrigatório' : null, frete.exigirRostoNaSaida ? 'pede rosto na saída' : null].filter(Boolean).join(' · ')}
            </p>
            {fotos.length > 0 && (
              <ul className="frete-m__fotos" aria-label="Fotos da carga">
                {fotos.map((f, i) => <li key={f.id}><a href={f.url} target="_blank" rel="noreferrer"><img src={f.url} alt={`Foto ${i + 1} da carga`} /></a></li>)}
              </ul>
            )}
          </section>

          <section className="frete-m__bloco" aria-labelledby="t-quem">
            <h2 id="t-quem">{frete.cliente ? 'Cliente' : frete.publicadoPorAgenciador ? 'Agenciador' : 'Empresa'}</h2>
            {frete.cliente
              ? <p>{abreviado(frete.cliente.nome)} · pessoa física</p>
              : <Reputacao nome={frete.empresa?.razaoSocial ?? quem.nome} perfil={perfil ?? undefined} />}
            {perfil && <p className="frete-c__texto--menor">Na plataforma desde {new Date(perfil.naPlataformaDesde).getFullYear()} · {contar(perfil.fretesConcluidos, 'frete concluído', 'fretes concluídos')}</p>}
            {fechado && (
              <div className="frete-m__enderecos">
                <p>Coleta: {frete.coleta.enderecoCompleto}</p>
                <p>Entrega: {frete.entrega.enderecoCompleto}</p>
                {frete.nomeDestinatario && <p>Quem recebe: {frete.nomeDestinatario}{frete.telefoneDestinatario && <> · <a href={`tel:${frete.telefoneDestinatario.replace(/\D/g, '')}`}>{frete.telefoneDestinatario}</a></>}</p>}
                <WhatsApp freteId={frete.id} nome={nomeCurto(frete)} />
              </div>
            )}
          </section>

          {meu && !aberto && frete.status !== 'CANCELADO' && (
            <section className="frete-m__bloco" aria-labelledby="t-andamento">
              <h2 id="t-andamento">Andamento</h2>
              <Marcos status={frete.status} eventos={eventos} visao="motorista" orientacao="vertical" motivoCancelamento={frete.motivoCancelamento} />
            </section>
          )}

          {meu && (frete.status === 'ENTREGUE' || frete.status === 'PAGO') && (
            <section className="frete-m__bloco" aria-labelledby="t-avaliacao">
              <h2 id="t-avaliacao">Como foi com {nomeCurto(frete)}?</h2>
              <Avaliar freteId={frete.id} lado="MOTORISTA" nomeAvaliado={quem.nome} perguntaNoTitulo />
            </section>
          )}

          {tokens && (minha || (meu && (frete.status === 'ACEITO' || frete.status === 'EM_TRANSITO'))) && (
            <section className="frete-m__bloco" aria-labelledby="t-documentos">
              <h2 id="t-documentos">Seus documentos para {quem.nome}</h2>
              <DocumentosDoMotorista freteId={frete.id} motoristaId={tokens.usuarioId} />
            </section>
          )}

          {meu && ['EM_TRANSITO', 'ENTREGUE', 'PAGO'].includes(frete.status) && <FretesDeVolta frete={frete} />}
        </div>

        <aside className="frete-m__acoes" aria-label="O que fazer">
          <Acoes dados={estado.dados} meu={meu} aberto={aberto} aoMudar={recarregar} />
        </aside>
      </div>
    </div>
  )
}

/** "Juliana M.": o motorista vê o primeiro nome e a inicial do sobrenome antes do endereço. */
function abreviado(nome: string) {
  const partes = nome.trim().split(/\s+/)
  return partes.length > 1 ? `${partes[0]} ${partes[partes.length - 1][0]}.` : partes[0]
}

/** O WhatsApp de quem contratou, depois de fechar. O pagamento fica no Fretaí, fora da conversa. */
function WhatsApp({ freteId, nome }: { freteId: string; nome: string }) {
  const [contato] = useRecurso(() => talvez(api<Contato>('GET', `/api/fretes/${freteId}/contato`)), [freteId])
  if (contato.fase !== 'pronto' || !contato.dados) return null
  return (
    <div className="frete-c__zap">
      <a className="botao botao--secundario botao--largo" href={linkWhatsApp(contato.dados.telefone)} target="_blank" rel="noreferrer">Chamar {nome} no WhatsApp</a>
      <p className="frete-c__texto--menor">Pagamento e comprovantes ficam no Fretaí, fora do WhatsApp. Não combine pagamento por fora.</p>
    </div>
  )
}

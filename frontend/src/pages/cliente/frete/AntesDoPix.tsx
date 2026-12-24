import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, comoProblema } from '../../../api/cliente'
import type { Frete, Proposta } from '../../../api/tipos'
import { CabecalhoPagina } from '../../../components/CabecalhoPagina'
import { CancelarComMotivo } from '../../../components/CancelarComMotivo'
import { Folha } from '../../../components/Folha'
import { RotaLinha } from '../../../components/RotaLinha'
import { Aviso } from '../../../components/ui'
import { CATEGORIAS, TIPOS_CARGA, diaDaSemana, reais } from '../../../formato'
import { useComputador } from '../../../largura'
import { useCancelamento, useConsultaPix, usePerfis, usePix, usePropostasAbertas, useUmaPorVez } from './acoesAntesDoPix'
import { pixPago, type DadosFrete } from './dados'
import { ConteudoDoPix } from './FolhaPix'
import { SituacaoDoPedido } from './SituacaoDoPedido'

const MOTIVOS = ['Não preciso mais do frete', 'Vou mudar a data', 'Achei outro jeito de levar']

const brl = (v: number) => `R$ ${reais(v)}`

/*
 * O pedido antes do Pix, nas três situações do canvas: procurando motorista, propostas de outro valor e
 * motorista que aceitou o valor. Aceitar uma proposta ou pagar abre a folha do Pix, que acompanha o banco
 * a cada 4 s enquanto está aberta. Cancelar pede o motivo; cancelado, o pedido diz que nada foi cobrado.
 */
export function AntesDoPix({ dados, recarregar }: { dados: DadosFrete; recarregar: () => void }) {
  const computador = useComputador()
  const vindo = useLocation().state as { publicado?: boolean; fotosQueFalharam?: number } | null
  const [frete, setFrete] = useState(dados.frete)
  const pix = usePix(frete.id, dados.pagamento)
  const [recusadas, setRecusadas] = useState<string[]>([])
  const { ocupado, erro, uma } = useUmaPorVez()
  const cancelamento = useCancelamento(frete, setFrete)
  const { propostasEstado, propostas } = usePropostasAbertas(frete, recusadas)
  const perfis = usePerfis(propostas, frete.motorista)
  useConsultaPix(pix.pixAberto && pix.pagamento?.status === 'PENDENTE', frete.id, pix.setPagamento)

  const aceitar = (p: Proposta) => uma(`aceitar-${p.id}`, async () => {
    await api('POST', `/api/propostas/${p.id}/aceite`)
    setFrete(await api<Frete>('GET', `/api/fretes/${frete.id}`))
    await pix.abrirPix()
  })
  const recusar = (p: Proposta) => uma(`recusar-${p.id}`, async () => {
    await api('POST', `/api/propostas/${p.id}/recusa`)
    setRecusadas((r) => [...r, p.id])
  })
  const pagar = () => uma('pagar', pix.abrirPix)
  const cancelado = frete.status === 'CANCELADO'
  const pago = pixPago(pix.pagamento)

  return (
    <div className="frete-c">
      {computador ? (
        <div className="pedido__topo">
          <Link to="/cliente" className="voltar">Meus fretes</Link>
          <h1 className="titulo-pagina">Seu pedido</h1>
        </div>
      ) : <CabecalhoPagina titulo="Seu pedido" voltar="/cliente" />}

      {vindo?.fotosQueFalharam && !cancelado && <AvisoFotos quantas={vindo.fotosQueFalharam} freteId={frete.id} />}

      <div className="frete-c__colunas">
        <ResumoDoPedido frete={frete} />
        <div className="frete-c__principal">
          <SituacaoDoPedido frete={frete} perfis={perfis} propostasEstado={propostasEstado} propostas={propostas} ocupado={ocupado}
            pagar={pagar} aceitar={aceitar} recusar={recusar} />

          {erro && <Aviso tom="perigo" titulo="Não deu certo.">{erro}</Aviso>}

          {!cancelado && (
            <button type="button" className="botao botao--fantasma frete-c__cancelar" aria-haspopup="dialog" onClick={() => cancelamento.setCancelarAberto(true)}>Cancelar pedido</button>
          )}
        </div>
      </div>

      <Folha aberta={pix.pixAberto} rotulo="Pagamento com Pix" aoFechar={() => pix.setPixAberto(false)}>
        <ConteudoDoPix pagamento={pix.pagamento} pago={pago} frete={frete} copiado={pix.copiado} copiar={pix.copiar}
          fechar={() => pix.setPixAberto(false)} acompanhar={() => { pix.setPixAberto(false); recarregar() }} />
      </Folha>

      <CancelarComMotivo
        aberta={cancelamento.cancelarAberto}
        titulo="Cancelar este pedido?"
        texto={pix.pagamento?.status === 'PENDENTE' ? 'Os motoristas deixam de ver o pedido. O Pix ainda não foi pago, então nada é cobrado.' : 'Os motoristas deixam de ver o pedido. Você ainda não pagou nada, então nada é cobrado.'}
        pergunta="Por que você quer cancelar?"
        motivos={MOTIVOS}
        rotuloConfirmar="Sim, cancelar pedido"
        rotuloManter="Manter o pedido"
        enviando={cancelamento.cancelando}
        erro={cancelamento.erroCancelar}
        aoConfirmar={cancelamento.cancelar}
        aoFechar={() => cancelamento.setCancelarAberto(false)}
      />
    </div>
  )
}

/** O que foi pedido, sempre à vista: o que vai, o dia, o tamanho do veículo, a rota e a oferta. */
function ResumoDoPedido({ frete }: { frete: Frete }) {
  const titulo = frete.tipoCarga && frete.tipoCarga !== 'OUTRO' ? TIPOS_CARGA[frete.tipoCarga] : frete.descricaoCarga?.split(/[.:,]/)[0] ?? 'Frete'
  const categoria = frete.categoriaVeiculo ? CATEGORIAS[frete.categoriaVeiculo].nome.split(' ')[0] : null
  return (
    <section className="frete-c__resumo" aria-label="Resumo do pedido">
      <div className="frete-c__titulo"><strong>{titulo}</strong><span>{diaDaSemana(frete.dataColeta)}{categoria && ` · ${categoria}`}</span></div>
      <RotaLinha coleta={frete.coleta} entrega={frete.entrega} distanciaKm={frete.distanciaKm} estimada={frete.distanciaEstimada} pontas="bairro-cidade" empilhada />
      {frete.valor != null && <p className="frete-c__oferta">Você ofereceu <strong>{brl(frete.valor)}</strong></p>}
      {!!frete.adicionalFeriado && frete.valorTotal != null && (
        <p className="frete-c__texto frete-c__texto--menor">
          {frete.nomeFeriado ? `Feriado (${frete.nomeFeriado})` : 'Coleta em feriado'}: mais {brl(frete.adicionalFeriado)} de adicional. Total de {brl(frete.valorTotal)}.
        </p>
      )}
    </section>
  )
}

function AvisoFotos({ quantas, freteId }: { quantas: number; freteId: string }) {
  return (
    <Aviso tom="alerta" titulo={quantas === 1 ? 'Uma foto não foi.' : `${quantas} fotos não foram.`}>
      O pedido foi feito, mas a conexão caiu no envio.
      <ReenviarFotos freteId={freteId} />
    </Aviso>
  )
}

/** Mandar de novo as fotos que não foram no pedido. Só enquanto o frete aceita fotos (antes de fechar). */
function ReenviarFotos({ freteId }: { freteId: string }) {
  const [estado, setEstado] = useState<'parado' | 'enviando' | 'foi' | 'erro'>('parado')
  const [mensagem, setMensagem] = useState<string | null>(null)
  async function enviar(lista: FileList | null) {
    if (!lista?.length) return
    setEstado('enviando')
    setMensagem(null)
    try {
      for (const arquivo of [...lista].slice(0, 5)) {
        const dados = new FormData()
        dados.append('foto', arquivo)
        await api('POST', `/api/fretes/${freteId}/fotos`, dados)
      }
      setEstado('foi')
    } catch (falha) {
      setEstado('erro')
      setMensagem(comoProblema(falha).detail)
    }
  }
  if (estado === 'foi') return <p role="status">Fotos enviadas.</p>
  return (
    <span className="reenviar">
      <label className="botao botao--secundario">
        {estado === 'enviando' ? 'Enviando…' : 'Mandar as fotos de novo'}
        <input type="file" accept="image/jpeg,image/png" multiple className="visualmente-oculto" disabled={estado === 'enviando'}
          onChange={(e) => { enviar(e.target.files); e.target.value = '' }} />
      </label>
      {mensagem && <span className="campo__erro" role="alert">{mensagem}</span>}
    </span>
  )
}

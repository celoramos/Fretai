import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { Problema, VerificacaoData } from '../../api/tipos'
import { CabecalhoPagina } from '../../components/CabecalhoPagina'
import { SairSemSalvar } from '../../components/SairSemSalvar'
import { Aviso } from '../../components/ui'
import { CATEGORIAS, diaDaSemana, lerReais, reais, TIPOS_CARGA } from '../../formato'
import { useComputador } from '../../largura'
import { comAdicional } from '../../previa'
import { useSessao } from '../../sessao'
import { comTaxa, fraseDaTaxa } from '../../taxa'
import { useTaxa } from '../../useTaxa'
import { useTitulo } from '../../useTitulo'
import { useDiaDaColeta, useLugar } from './pedir/consultas'
import { PassoDois } from './pedir/PassoDois'
import { PassoUm } from './pedir/PassoUm'
import { CHAVE_RASCUNHO, errosDoPasso1, type Rascunho, useRascunho, VAZIO } from './pedir/pedido'
import { Secao } from './pedir/Secao'
import { errosDoFormulario, type Formulario, useEnvioDoPedido, useFotosDoPedido, usePassoNaUrl } from './pedir/usePedido'

/*
 * Pedir frete, como no canvas: no celular em dois passos (o que e onde; veículo, quem recebe e valor), com o
 * passo na URL para o voltar do navegador voltar ao passo 1; no computador uma página, com o resumo ao lado.
 * O endereço é CEP, número e complemento, porque é do CEP que a API tira a cidade e a distância.
 */
export function PedirFrete() {
  useTitulo('Pedir frete')
  const { conta } = useSessao()
  const computador = useComputador()
  const { params, passo, irPara } = usePassoNaUrl(computador)
  const usuarioId = conta?.usuarioId ?? ''
  const [r, setR] = useRascunho(`${CHAVE_RASCUNHO}.${usuarioId}`, params)
  const muda = <K extends keyof Rascunho>(campo: K) => (valor: Rascunho[K]) => setR((x) => ({ ...x, [campo]: valor }))
  const fotos = useFotosDoPedido()
  const envio = useEnvioDoPedido({ r, fotos: fotos.fotos, computador, passo, irPara, usuarioId })
  const alterado = foiAlterado(r, fotos.fotos.length)

  // Feriado muda o preço (a API soma um adicional) e quem aceita: a pessoa fica sabendo enquanto escolhe a data.
  const diaAtual = useDiaDaColeta(r.dataColeta)
  const taxa = useTaxa()

  const lugarColeta = useLugar(r.coleta.cep)
  const lugarEntrega = useLugar(r.entrega.cep)
  // Abrir direto no passo 2 com o passo 1 vazio (recarregar a página) volta ao passo 1.
  useEffect(() => {
    if (passo === 2 && Object.keys(errosDoPasso1(r)).length > 0) irPara(1, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passo])

  const { soltos, ...erros } = errosDoFormulario(envio.tentou ? errosDoPasso1(r) : {}, envio.problema)
  const form: Formulario = { r, muda, ...erros }
  const { mostra1, mostra2 } = quaisPassos(computador, passo)
  const rotuloPedir = rotuloDoPedido(envio.enviando, valorDoFrete(r.valor, diaAtual), taxa)

  return (
    <div className="pedido">
      <TopoDoPedido computador={computador} passo={passo} params={params} />

      <form ref={envio.formulario} id="pedido-form" className="pedido__corpo" onSubmit={envio.pedir} noValidate>
        <div className="pedido__campos">
          {mostra1 && <PassoUm form={form} lugarColeta={lugarColeta} lugarEntrega={lugarEntrega} diaAtual={diaAtual} fotos={fotos} />}

          {mostra2 && (
            <PassoDois form={form}>
              {!computador && (
                <>
                  <Secao titulo="Quanto você oferece" id="t-valor"><CampoValor form={form} computador={computador} dia={diaAtual} taxa={taxa} /></Secao>
                  <Secao titulo="Resumo" id="t-resumo"><Resumo r={r} lugarColeta={lugarColeta} lugarEntrega={lugarEntrega} /></Secao>
                  <AvisoGeral problema={envio.problema} soltos={soltos} />
                </>
              )}
            </PassoDois>
          )}
          {!computador && passo === 1 && <AvisoGeral problema={envio.problema} soltos={soltos} />}
        </div>

        {computador && (
          <aside className="pedido__lado" aria-labelledby="t-seu-pedido">
            <h2 id="t-seu-pedido">Seu pedido</h2>
            <Resumo r={r} lugarColeta={lugarColeta} lugarEntrega={lugarEntrega} />
            <CampoValor form={form} computador={computador} dia={diaAtual} taxa={taxa} />
            <AvisoGeral problema={envio.problema} soltos={soltos} />
            <button type="submit" className="botao botao--primario botao--largo" disabled={envio.enviando}>{rotuloPedir}</button>
          </aside>
        )}
      </form>

      {/* No celular o botão fica preso embaixo, como no canvas. */}
      {!computador && <RodapeDoPedido passo={passo} continuar={envio.continuar} enviando={envio.enviando} rotuloPedir={rotuloPedir} />}
      <SairSemSalvar alterado={alterado && !envio.enviando} />
    </div>
  )
}

const foiAlterado = (r: Rascunho, fotos: number) => JSON.stringify(r) !== JSON.stringify(VAZIO) || fotos > 0
const quaisPassos = (computador: boolean, passo: 1 | 2) => ({ mostra1: computador || passo === 1, mostra2: computador || passo === 2 })

/** O que o motorista recebe: o oferecido e, em feriado, o adicional. */
function valorDoFrete(digitado: string, dia: VerificacaoData | null) {
  const oferta = lerReais(digitado)
  return comAdicional(oferta, dia?.adicionalPercentual)?.total ?? oferta
}

/** O valor do botão é o que a pessoa vai pagar: já com o adicional do feriado e a taxa. */
function rotuloDoPedido(enviando: boolean, frete: number, taxa: number | null) {
  const valor = comTaxa(frete, taxa)?.total ?? frete
  return enviando ? 'Pedindo…' : Number.isFinite(valor) && valor > 0 ? `Pedir frete por R$ ${reais(valor)}` : 'Pedir frete'
}

function TopoDoPedido({ computador, passo, params }: { computador: boolean; passo: 1 | 2; params: URLSearchParams }) {
  if (computador) {
    return (
      <div className="pedido__topo">
        <Link to="/cliente" className="voltar">Meus fretes</Link>
        <h1 className="titulo-pagina">Pedir frete</h1>
      </div>
    )
  }
  return (
    <>
      <CabecalhoPagina titulo="Pedir frete" voltar={passo === 2 ? `?${new URLSearchParams([...params].filter(([k]) => k !== 'passo'))}` : '/cliente'}>
        <span className="pedido__passo">{passo} de 2</span>
      </CabecalhoPagina>
      <div className="pedido__progresso" aria-hidden="true"><span className="pedido__barra pedido__barra--feita" /><span className={passo === 2 ? 'pedido__barra pedido__barra--feita' : 'pedido__barra'} /></div>
    </>
  )
}

function Resumo({ r, lugarColeta, lugarEntrega }: { r: Rascunho; lugarColeta: ReturnType<typeof useLugar>; lugarEntrega: ReturnType<typeof useLugar> }) {
  const rota = lugarColeta?.texto && lugarEntrega?.texto ? `${lugarColeta.texto.split(',')[0]} → ${lugarEntrega.texto.split(',')[0]}` : null
  return (
    <dl className="pedido__resumo">
      <div><dt>O quê</dt><dd>{r.tipo ? TIPOS_CARGA[r.tipo] : 'Falta escolher'}</dd></div>
      <div><dt>Quando</dt><dd>{r.dataColeta ? diaDaSemana(r.dataColeta) : 'Falta escolher'}</dd></div>
      <div><dt>Rota</dt><dd>{rota ?? 'Falta o CEP'}</dd></div>
      <div><dt>Veículo</dt><dd>{CATEGORIAS[r.categoria].nome}</dd></div>
    </dl>
  )
}

function CampoValor({ form: { r, muda, erro, invalido, descrito }, computador, dia, taxa }: {
  form: Formulario; computador: boolean; dia: VerificacaoData | null; taxa: number | null
}) {
  const soma = comAdicional(lerReais(r.valor), dia?.adicionalPercentual)
  return (
    <div className="campo">
      <label htmlFor="valor" className="campo__rotulo">{computador ? 'Quanto você oferece' : 'Valor oferecido em reais'}</label>
      <div className="pedido__reais">
        <span aria-hidden="true">R$</span>
        <input id="valor" inputMode="decimal" className="campo__entrada campo__entrada--numero" value={r.valor} placeholder="380"
          onChange={(e) => muda('valor')(e.target.value)} aria-invalid={invalido('valor')} aria-describedby={descrito('valor', 'valor-ajuda')} />
      </div>
      {erro('valor') ? <p id="valor-erro" className="campo__erro">{erro('valor')}</p>
        : <p id="valor-ajuda" className="campo__ajuda">O motorista pode aceitar esse valor ou mandar outro. Você só paga quando fechar com um deles, por Pix, e o dinheiro fica guardado até a entrega.</p>}
      <p className="campo__ajuda" aria-live="polite">{soma && `Feriado: mais R$ ${reais(soma.adicional)} de adicional. Total de R$ ${reais(soma.total)}.`}</p>
      <p className="campo__ajuda" aria-live="polite">{fraseDaTaxa(valorDoFrete(r.valor, dia), taxa)}</p>
    </div>
  )
}

function AvisoGeral({ problema, soltos }: { problema: Problema | null; soltos: string[] }) {
  return (
    <div id="erro-pedir" tabIndex={-1} aria-live="polite">
      {problema && (!problema.erros || soltos.length > 0) && <Aviso tom="perigo" titulo={problema.title}>{soltos.join(' ') || problema.detail}</Aviso>}
    </div>
  )
}

function RodapeDoPedido({ passo, continuar, enviando, rotuloPedir }: { passo: 1 | 2; continuar: () => void; enviando: boolean; rotuloPedir: string }) {
  return (
    <div className="pedido__rodape">
      {passo === 1
        ? <button type="button" className="botao botao--primario botao--largo" onClick={continuar}>Continuar</button>
        : <button type="submit" form="pedido-form" className="botao botao--primario botao--largo" disabled={enviando}>{rotuloPedir}</button>}
    </div>
  )
}

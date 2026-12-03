import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, comoProblema } from '../../api/cliente'
import type { Frete, Problema, TipoCarga } from '../../api/tipos'
import { CabecalhoPagina } from '../../components/CabecalhoPagina'
import { CamposPonta } from '../../components/CamposPonta'
import { CaixaRostoNaSaida } from '../../components/RostoNaSaida'
import { SairSemSalvar } from '../../components/SairSemSalvar'
import { Aviso, Campo } from '../../components/ui'
import { CAPACIDADE_KG, CATEGORIAS, dataCurta, diaDaSemana, FAIXAS_PESO, hoje, lerReais, levaCategoria, ORDEM_CATEGORIAS, reais, suportaPeso, TIPOS_CARGA } from '../../formato'
import { useComputador } from '../../largura'
import { useSessao } from '../../sessao'
import { useTitulo } from '../../useTitulo'
import { Fotos } from './pedir/Fotos'
import { useDiaDaColeta, useLugar } from './pedir/consultas'
import { CHAVE_RASCUNHO, DESENHADOS, DO_PASSO_1, enviarFotos, errosDoPasso1, kg, MAIS, MAX_FOTOS, montarPedido, pesoDe, type Rascunho, useRascunho, VAZIO } from './pedir/pedido'

/*
 * Pedir frete, como no canvas: no celular em dois passos (o que e onde; veículo, quem recebe e valor), com o
 * passo na URL para o voltar do navegador voltar ao passo 1; no computador uma página, com o resumo ao lado.
 * O endereço é CEP, número e complemento, porque é do CEP que a API tira a cidade e a distância.
 */
export function PedirFrete() {
  useTitulo('Pedir frete')
  const { tokens } = useSessao()
  const navegar = useNavigate()
  const computador = useComputador()
  const [params, setParams] = useSearchParams()
  const passo = !computador && params.get('passo') === '2' ? 2 : 1
  const chaveRascunho = `${CHAVE_RASCUNHO}.${tokens?.usuarioId ?? ''}`
  const [r, setR] = useRascunho(chaveRascunho, params)
  const muda = <K extends keyof Rascunho>(campo: K) => (valor: Rascunho[K]) => setR((x) => ({ ...x, [campo]: valor }))
  const [fotos, setFotos] = useState<{ arquivo: File; url: string }[]>([])
  const [erroFotos, setErroFotos] = useState<string | null>(null)
  // Depois da primeira tentativa, os erros do passo 1 acompanham o que a pessoa corrige.
  const [tentou, setTentou] = useState(false)
  const locais = tentou ? errosDoPasso1(r) : {}
  const [problema, setProblema] = useState<Problema | null>(null)
  const [enviando, setEnviando] = useState(false)
  const pedindo = useRef(false)
  const formulario = useRef<HTMLFormElement>(null)
  const alterado = JSON.stringify(r) !== JSON.stringify(VAZIO) || fotos.length > 0

  // Feriado muda o preço (a API soma um adicional) e quem aceita: a pessoa fica sabendo enquanto escolhe a data.
  const diaAtual = useDiaDaColeta(r.dataColeta)

  const lugarColeta = useLugar(r.coleta.cep)
  const lugarEntrega = useLugar(r.entrega.cep)

  // Abrir direto no passo 2 com o passo 1 vazio (recarregar a página) volta ao passo 1.
  useEffect(() => {
    if (passo === 2 && Object.keys(errosDoPasso1(r)).length > 0) irPara(1, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passo])

  // As miniaturas são URLs do navegador: liberadas quando a foto sai ou a página fecha.
  const urls = useRef(fotos)
  urls.current = fotos
  useEffect(() => () => urls.current.forEach((f) => URL.revokeObjectURL(f.url)), [])

  function irPara(n: 1 | 2, trocar = false) {
    const novos = new URLSearchParams(params)
    if (n === 2) novos.set('passo', '2')
    else novos.delete('passo')
    setParams(novos, { replace: trocar })
    window.scrollTo({ top: 0 })
  }

  function focarPrimeiroErro() {
    requestAnimationFrame(() => {
      const primeiro = formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ;(primeiro ?? document.getElementById('erro-pedir'))?.focus()
    })
  }

  function continuar() {
    const e = errosDoPasso1(r)
    setTentou(true)
    setProblema(null)
    if (Object.keys(e).length) return focarPrimeiroErro()
    irPara(2)
  }

  function escolherFotos(lista: FileList | null) {
    if (!lista) return
    const novas = [...lista].filter((f) => f.type === 'image/jpeg' || f.type === 'image/png')
    const cabem = MAX_FOTOS - fotos.length
    setErroFotos(novas.length > cabem ? `Escolha até ${MAX_FOTOS} fotos.` : novas.length < lista.length ? 'As fotos têm que ser JPEG ou PNG.' : null)
    setFotos((x) => [...x, ...novas.slice(0, Math.max(cabem, 0)).map((arquivo) => ({ arquivo, url: URL.createObjectURL(arquivo) }))])
  }
  function tirarFoto(i: number) {
    URL.revokeObjectURL(fotos[i].url)
    setFotos((x) => x.filter((_, j) => j !== i))
    setErroFotos(null)
  }

  async function pedir(e: FormEvent) {
    e.preventDefault()
    if (pedindo.current) return
    if (passo === 1 && !computador) return continuar()
    const doPasso1 = errosDoPasso1(r)
    setTentou(true)
    if (Object.keys(doPasso1).length) {
      if (!computador) irPara(1)
      return focarPrimeiroErro()
    }
    pedindo.current = true
    setEnviando(true)
    setProblema(null)
    const pedido = montarPedido(r, tokens?.usuarioId ?? '')
    let novo: Frete
    try {
      novo = await api<Frete>('POST', '/api/fretes', pedido)
    } catch (falha) {
      const p = comoProblema(falha)
      setProblema(p)
      setEnviando(false)
      pedindo.current = false
      // No celular, erro de um campo do passo 1 leva de volta a ele.
      if (!computador && passo === 2 && Object.keys(p.erros ?? {}).some((c) => DO_PASSO_1.includes(c))) irPara(1)
      return focarPrimeiroErro()
    }
    const falharam = await enviarFotos(novo.id, fotos)
    navegar(`/cliente/fretes/${novo.id}`, { state: { publicado: true, fotosQueFalharam: falharam || undefined } })
  }

  const erro = (...campos: string[]) => campos.map((c) => locais[c] ?? problema?.erros?.[c]).find(Boolean)
  const invalido = (c: string) => (erro(c) ? true : undefined)
  const descrito = (c: string, ajuda?: string) => (erro(c) ? `${c.replace('.', '-')}-erro` : ajuda)
  const soltos = Object.entries(problema?.erros ?? {}).filter(([c]) => !DESENHADOS.has(c)).map(([, m]) => m)
  const valor = lerReais(r.valor)
  const rotuloPedir = enviando ? 'Pedindo…' : Number.isFinite(valor) && valor > 0 ? `Pedir frete por R$ ${reais(valor)}` : 'Pedir frete'
  const mostra1 = computador || passo === 1
  const mostra2 = computador || passo === 2
  // O tamanho escolhido não leva o peso: aponta o menor que leva (CategoriaVeiculo.suporta da API).
  const peso = pesoDe(r)
  const pequeno = Number.isFinite(peso) && peso > 0 && !suportaPeso(r.categoria, peso)
  const maiorQueLeva = ORDEM_CATEGORIAS.find((c) => levaCategoria(c, r.categoria) && suportaPeso(c, peso))
  const lugar = (l: ReturnType<typeof useLugar>) => (l ? l.texto ?? 'CEP não encontrado' : null)
  const rota = lugarColeta?.texto && lugarEntrega?.texto ? `${lugarColeta.texto.split(',')[0]} → ${lugarEntrega.texto.split(',')[0]}` : null

  const resumo = (
    <dl className="pedido__resumo">
      <div><dt>O quê</dt><dd>{r.tipo ? TIPOS_CARGA[r.tipo] : 'Falta escolher'}</dd></div>
      <div><dt>Quando</dt><dd>{r.dataColeta ? diaDaSemana(r.dataColeta) : 'Falta escolher'}</dd></div>
      <div><dt>Rota</dt><dd>{rota ?? 'Falta o CEP'}</dd></div>
      <div><dt>Veículo</dt><dd>{CATEGORIAS[r.categoria].nome}</dd></div>
    </dl>
  )

  const campoValor = (
    <div className="campo">
      <label htmlFor="valor" className="campo__rotulo">{computador ? 'Quanto você oferece' : 'Valor oferecido em reais'}</label>
      <div className="pedido__reais">
        <span aria-hidden="true">R$</span>
        <input id="valor" inputMode="decimal" className="campo__entrada campo__entrada--numero" value={r.valor} placeholder="380"
          onChange={(e) => muda('valor')(e.target.value)} aria-invalid={invalido('valor')} aria-describedby={descrito('valor', 'valor-ajuda')} />
      </div>
      {erro('valor') ? <p id="valor-erro" className="campo__erro">{erro('valor')}</p>
        : <p id="valor-ajuda" className="campo__ajuda">O motorista pode aceitar esse valor ou mandar outro. Você só paga quando fechar com um deles, por Pix, e o dinheiro fica guardado até a entrega.</p>}
    </div>
  )

  const avisoGeral = (
    <div id="erro-pedir" tabIndex={-1} aria-live="polite">
      {problema && (!problema.erros || soltos.length > 0) && <Aviso tom="perigo" titulo={problema.title}>{soltos.join(' ') || problema.detail}</Aviso>}
    </div>
  )

  return (
    <div className="pedido">
      {computador ? (
        <div className="pedido__topo">
          <Link to="/cliente" className="voltar">Meus fretes</Link>
          <h1 className="titulo-pagina">Pedir frete</h1>
        </div>
      ) : (
        <>
          <CabecalhoPagina titulo="Pedir frete" voltar={passo === 2 ? `?${new URLSearchParams([...params].filter(([k]) => k !== 'passo'))}` : '/cliente'}>
            <span className="pedido__passo">{passo} de 2</span>
          </CabecalhoPagina>
          <div className="pedido__progresso" aria-hidden="true"><span className="pedido__barra pedido__barra--feita" /><span className={passo === 2 ? 'pedido__barra pedido__barra--feita' : 'pedido__barra'} /></div>
        </>
      )}

      <form ref={formulario} id="pedido-form" className="pedido__corpo" onSubmit={pedir} noValidate>
        <div className="pedido__campos">
          {mostra1 && (
            <>
              <Secao titulo="De onde e para onde" id="t-rota">
                <div className="pedido__pontas">
                  <div className="pedido__ponta">
                    <CamposPonta id="coleta" titulo="Coleta" exemploCep="41810-000" exemploComplemento="Apto 302" ponta={r.coleta}
                      mudar={muda('coleta')} erroCep={erro('coleta.cep', 'coleta')} />
                    {lugar(lugarColeta) && <p className="pedido__lugar">{lugar(lugarColeta)}</p>}
                  </div>
                  <div className="pedido__ponta">
                    <CamposPonta id="entrega" titulo="Entrega" exemploCep="42700-000" exemploComplemento="Casa 2" ponta={r.entrega}
                      mudar={muda('entrega')} erroCep={erro('entrega.cep', 'entrega')} />
                    {lugar(lugarEntrega) && <p className="pedido__lugar">{lugar(lugarEntrega)}</p>}
                  </div>
                </div>
                <Campo id="dataColeta" rotulo="Dia da coleta" erro={erro('dataColeta')}>
                  <input id="dataColeta" aria-required="true" type="date" className="campo__entrada pedido__data" min={hoje()} value={r.dataColeta}
                    onChange={(e) => muda('dataColeta')(e.target.value)} aria-invalid={invalido('dataColeta')}
                    aria-describedby={descrito('dataColeta', 'data-coleta-dia')} />
                </Campo>
                <p id="data-coleta-dia" className="campo__ajuda" aria-live="polite">
                  {diaAtual?.feriado && `${dataCurta(diaAtual.data)} é feriado${diaAtual.nomeFeriado ? ` (${diaAtual.nomeFeriado})` : ''}. Frete em feriado tem um adicional sobre o valor, e nem todo motorista pega.`}
                  {diaAtual && !diaAtual.feriado && diaAtual.domingo && `${dataCurta(diaAtual.data)} é domingo.`}
                </p>
              </Secao>

              <Secao titulo="O que vai levar" id="t-carga">
                <fieldset className="pedido__tipos" aria-describedby={erro('tipoCarga') ? 'tipoCarga-erro' : undefined}>
                  <legend className="visualmente-oculto">Tipo de frete</legend>
                  <div className="escolhas">
                    {(Object.keys(TIPOS_CARGA) as TipoCarga[]).map((t) => (
                      <label key={t} className="escolha">
                        <input type="radio" name="tipo" className="escolha__caixa" checked={r.tipo === t} onChange={() => muda('tipo')(t)}
                          aria-invalid={invalido('tipoCarga')} />
                        {TIPOS_CARGA[t]}
                      </label>
                    ))}
                  </div>
                  {erro('tipoCarga') && <p id="tipoCarga-erro" className="campo__erro">{erro('tipoCarga')}</p>}
                </fieldset>
                <Campo id="descricaoCarga" rotulo="Conte o que vai no veículo" erro={erro('descricaoCarga')}>
                  <textarea id="descricaoCarga" aria-required="true" className="campo__entrada pedido__descricao" maxLength={500} value={r.descricao}
                    placeholder="Geladeira, fogão, cama de casal e umas 15 caixas." onChange={(e) => muda('descricao')(e.target.value)}
                    aria-invalid={invalido('descricaoCarga')} aria-describedby={descrito('descricaoCarga')} />
                </Campo>
                <div className="pedido__par">
                  <div className="pedido__peso">
                    <Campo id="pesoKg" rotulo="Peso aproximado" erro={r.faixa === MAIS ? undefined : erro('pesoKg')}>
                      <select id="pesoKg" aria-required="true" className="campo__entrada" value={r.faixa} onChange={(e) => muda('faixa')(e.target.value)}
                        aria-invalid={r.faixa === MAIS ? undefined : invalido('pesoKg')} aria-describedby={r.faixa === MAIS ? undefined : descrito('pesoKg')}>
                        <option value="" disabled>Escolha</option>
                        {FAIXAS_PESO.map((f) => <option key={f.rotulo} value={f.kg ?? MAIS}>{f.rotulo}</option>)}
                      </select>
                    </Campo>
                    {r.faixa === MAIS && (
                      <Campo id="pesoKgNumero" rotulo="Peso em kg" erro={erro('pesoKg')}>
                        <input id="pesoKgNumero" aria-required="true" inputMode="decimal" className="campo__entrada campo__entrada--numero" value={r.pesoKg} placeholder="2500"
                          onChange={(e) => muda('pesoKg')(e.target.value)} aria-invalid={invalido('pesoKg')}
                          aria-describedby={erro('pesoKg') ? 'pesoKgNumero-erro' : undefined} />
                      </Campo>
                    )}
                  </div>
                  <Fotos fotos={fotos} erro={erroFotos} escolher={escolherFotos} tirar={tirarFoto} />
                </div>
              </Secao>
            </>
          )}

          {mostra2 && (
            <>
              <fieldset className="pedido__secao pedido__veiculos">
                <legend>Qual veículo?</legend>
                <div className="opcoes">
                  {ORDEM_CATEGORIAS.map((c) => (
                    <label key={c} className="opcao">
                      <input type="radio" name="categoria" checked={r.categoria === c} onChange={() => muda('categoria')(c)} />
                      <span className="opcao__texto"><strong>{CATEGORIAS[c].nome}</strong><span>{CATEGORIAS[c].cabe}</span><span>{CATEGORIAS[c].exemplo}</span></span>
                    </label>
                  ))}
                </div>
                {erro('categoriaVeiculo') && <p className="campo__erro">{erro('categoriaVeiculo')}</p>}
                <div aria-live="polite">
                  {pequeno && maiorQueLeva && (
                    <Aviso tom="alerta" titulo={`${CATEGORIAS[r.categoria].nome} leva até ${kg(Number(CAPACIDADE_KG[r.categoria]))} kg.`}
                      acao={<button type="button" className="botao botao--secundario" onClick={() => muda('categoria')(maiorQueLeva)}>
                        Pedir {CATEGORIAS[maiorQueLeva].nome.toLowerCase()}
                      </button>}>
                      Sua carga {r.faixa === MAIS ? 'tem' : 'pode chegar a'} {kg(peso)} kg. Assim, só {maiorQueLeva === 'CAMINHAO' ? 'caminhão' : 'van ou caminhão'} vai poder aceitar o frete.
                    </Aviso>
                  )}
                </div>
                <p className="campo__ajuda">Carro de passeio e moto não fazem frete no Fretaí.</p>
              </fieldset>

              <Secao titulo="Quem recebe" id="t-recebe">
                <div className="pedido__par">
                  <Campo id="nomeDestinatario" rotulo="Nome" erro={erro('nomeDestinatario')}>
                    <input id="nomeDestinatario" className="campo__entrada" maxLength={100} autoComplete="off" value={r.nomeDestinatario}
                      onChange={(e) => muda('nomeDestinatario')(e.target.value)} aria-invalid={invalido('nomeDestinatario')} aria-describedby={descrito('nomeDestinatario')} />
                  </Campo>
                  <Campo id="telefoneDestinatario" rotulo="Celular" erro={erro('telefoneDestinatario')}>
                    <input id="telefoneDestinatario" type="tel" inputMode="tel" className="campo__entrada" maxLength={20} autoComplete="off" placeholder="(71) 98877-1234"
                      value={r.telefoneDestinatario} onChange={(e) => muda('telefoneDestinatario')(e.target.value)}
                      aria-invalid={invalido('telefoneDestinatario')} aria-describedby={descrito('telefoneDestinatario', 'quem-recebe-ajuda')} />
                  </Campo>
                </div>
                <p id="quem-recebe-ajuda" className="campo__ajuda">É quem assina na entrega. Essa pessoa recebe um código para avisar se algo chegar errado.</p>
              </Secao>

              <Secao titulo="Na saída" id="t-saida">
                <CaixaRostoNaSaida marcada={r.rosto} aoMudar={muda('rosto')} />
              </Secao>

              {!computador && (
                <>
                  <Secao titulo="Quanto você oferece" id="t-valor">{campoValor}</Secao>
                  <Secao titulo="Resumo" id="t-resumo">{resumo}</Secao>
                  {avisoGeral}
                </>
              )}
            </>
          )}
          {!computador && passo === 1 && avisoGeral}
        </div>

        {computador && (
          <aside className="pedido__lado" aria-labelledby="t-seu-pedido">
            <h2 id="t-seu-pedido">Seu pedido</h2>
            {resumo}
            {campoValor}
            {avisoGeral}
            <button type="submit" className="botao botao--primario botao--largo" disabled={enviando}>{rotuloPedir}</button>
          </aside>
        )}
      </form>

      {/* No celular o botão fica preso embaixo, como no canvas. */}
      {!computador && (
        <div className="pedido__rodape">
          {passo === 1
            ? <button type="button" className="botao botao--primario botao--largo" onClick={continuar}>Continuar</button>
            : <button type="submit" form="pedido-form" className="botao botao--primario botao--largo" disabled={enviando}>{rotuloPedir}</button>}
        </div>
      )}
      <SairSemSalvar alterado={alterado && !enviando} />
    </div>
  )
}

function Secao({ titulo, id, children }: { titulo: string; id: string; children: ReactNode }) {
  return (
    <section className="pedido__secao" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      {children}
    </section>
  )
}

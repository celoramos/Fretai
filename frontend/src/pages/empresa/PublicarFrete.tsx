import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, comoProblema } from '../../api/cliente'
import type { Frete, Problema, PublicarFrete as Pedido, VerificacaoData } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { CadastroEmAnalise } from '../../components/CadastroEmAnalise'
import { SairSemSalvar } from '../../components/SairSemSalvar'
import { Aviso, ErroCarga, Esqueleto } from '../../components/ui'
import { CaixaRostoNaSaida } from '../../components/RostoNaSaida'
import { useSessao } from '../../sessao'
import { useTaxa } from '../../useTaxa'
import { useTitulo } from '../../useTitulo'
import { FimDoFormulario, GrupoCaminhao, GrupoCarga, GrupoPontas, GrupoQuando, GrupoValor } from './publicar/Grupos'
import { assinatura, CAMPOS_DESENHADOS, pedidoDe, RASCUNHO_VAZIO, rascunhoDe, type Rascunho } from './publicar/rascunho'
import { Resumo } from './publicar/Resumo'
import { usePrevia } from './publicar/usePrevia'
import { useCadastroPendente } from './useCadastro'

/*
 * Publicar frete: o formulário segue a ordem em que a empresa pensa o frete (de onde para onde, quando,
 * o quê, em que caminhão, por quanto). Cada assunto num cartão. Ao lado (no celular, logo antes do botão) o
 * resumo mostra o frete se formando: cidades, distância e piso ANTT, que a API calcula a partir dos CEPs.
 */
export function PublicarFrete() {
  useTitulo('Publicar frete')
  const { conta } = useSessao()
  const navegar = useNavigate()
  const [pendente, mudarCadastro] = useCadastroPendente(conta?.empresaId)
  if (pendente) {
    return (
      <div className="publicar">
        <Link to="/empresa" className="voltar">Todos os fretes</Link>
        <h1 className="titulo-pagina">Publicar frete</h1>
        <CadastroEmAnalise empresa={pendente} aoMudar={mudarCadastro} />
      </div>
    )
  }
  return (
    <div className="publicar">
      <Link to="/empresa" className="voltar">Todos os fretes</Link>
      <h1 className="titulo-pagina">Publicar frete</h1>
      <FormularioFrete inicial={RASCUNHO_VAZIO} rotuloEnviar="Publicar frete" rotuloEnviando="Publicando…" cancelarPara="/empresa"
        enviar={async (pedido) => {
          const novo = await api<Frete>('POST', `/api/fretes/empresa/${conta?.empresaId}`, pedido)
          navegar(`/empresa/fretes/${novo.id}`, { state: { publicado: true } })
        }} />
    </div>
  )
}

/*
 * Editar: o mesmo formulário, preenchido. A API só aceita enquanto o frete não recebeu proposta (depois
 * disso o motorista negociou em cima do anúncio, e mudar o anúncio mudaria o que ele aceitou).
 */
export function EditarFrete() {
  useTitulo('Editar frete')
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const [estado, recarregar] = useRecurso(() => api<Frete>('GET', `/api/fretes/${id}`), [id])

  if (estado.fase === 'carregando') return <div className="publicar">{estado.mostrarEsqueleto && <><Esqueleto linhas={2} /><Esqueleto linhas={6} /></>}</div>
  if (estado.fase === 'erro') return <div className="publicar"><ErroCarga problema={estado.problema} tentarDeNovo={recarregar} /></div>

  const frete = estado.dados
  const voltar = <Link to={`/empresa/fretes/${frete.id}`} className="voltar">{frete.coleta.cidade} para {frete.entrega.cidade}</Link>
  if (frete.status !== 'PUBLICADO') {
    return (
      <div className="publicar">
        {voltar}
        <h1 className="titulo-pagina">Editar frete</h1>
        <Aviso tom="alerta" titulo="Este frete não pode mais ser editado."
          acao={<Link to={`/empresa/fretes/${frete.id}`} className="botao botao--secundario">Ver o frete</Link>}>
          {frete.status === 'CANCELADO'
            ? 'Frete cancelado fica como está.'
            : 'Depois da primeira proposta o anúncio fica como está, porque o motorista negociou em cima dele. Para mudar alguma coisa, cancele e publique de novo.'}
        </Aviso>
      </div>
    )
  }
  return (
    <div className="publicar">
      {voltar}
      <h1 className="titulo-pagina">Editar frete</h1>
      <p className="detalhe">Dá para editar enquanto nenhum motorista mandou proposta. A distância e o piso ANTT são calculados de novo com o que você salvar.</p>
      <FormularioFrete key={frete.id} inicial={rascunhoDe(frete)} rotuloEnviar="Salvar alterações" rotuloEnviando="Salvando…"
        cancelarPara={`/empresa/fretes/${frete.id}`}
        enviar={async (pedido) => {
          await api<Frete>('PUT', `/api/fretes/${frete.id}`, pedido)
          navegar(`/empresa/fretes/${frete.id}`, { state: { editado: true } })
        }} />
    </div>
  )
}

function FormularioFrete({ inicial, enviar, rotuloEnviar, rotuloEnviando, cancelarPara }: {
  inicial: Rascunho
  /** Manda o pedido e navega; se lançar, o erro aparece no formulário. */
  enviar: (pedido: Pedido) => Promise<void>
  rotuloEnviar: string
  rotuloEnviando: string
  cancelarPara: string
}) {
  const [r, setR] = useState(inicial)
  const [base] = useState(() => assinatura(inicial))
  const muda = <K extends keyof Rascunho>(campo: K) => (valor: Rascunho[K]) => setR((x) => ({ ...x, [campo]: valor }))

  const [dia, setDia] = useState<VerificacaoData | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const formulario = useRef<HTMLFormElement>(null)
  const { conta } = useSessao()
  const previa = usePrevia(conta?.empresaId, r)
  const taxa = useTaxa()

  // Mudou alguma coisa desde que abriu: sair por link, voltar, fechar a aba ou recarregar pergunta antes.
  const alterado = assinatura(r) !== base

  // Feriado e domingo mudam quem pode pegar o frete: a empresa fica sabendo enquanto escolhe a data.
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.dataColeta)) return
    let vivo = true
    api<VerificacaoData>('GET', `/api/calendario/verificacao?data=${r.dataColeta}`)
      .then((v) => vivo && setDia(v))
      .catch(() => undefined) // sem a verificação o formulário segue; a API marca o feriado ao salvar
    return () => {
      vivo = false
    }
  }, [r.dataColeta])

  // A resposta vale só para a data que está no campo: trocar a data some com o aviso da anterior.
  const diaAtual = dia?.data === r.dataColeta ? dia : null
  const erro = (...campos: string[]) => campos.map((c) => problema?.erros?.[c]).find(Boolean)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setProblema(null)
    setEnviando(true)
    try {
      await enviar(pedidoDe(r))
    } catch (falha) {
      setProblema(comoProblema(falha))
      setEnviando(false)
      // O primeiro campo com erro recebe o foco; sem erro por campo, o aviso no fim do formulário.
      requestAnimationFrame(() => {
        const primeiro = formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ;(primeiro ?? document.getElementById('erro-publicar'))?.focus()
      })
    }
  }

  // Erro de campo que não tem lugar no formulário (ex.: coleta.numero) sobe para o aviso do fim, para não sumir.
  const soltos = Object.entries(problema?.erros ?? {}).filter(([c]) => !CAMPOS_DESENHADOS.has(c)).map(([, m]) => m)

  return (
    <>
      <form ref={formulario} className="publicar__form" onSubmit={salvar} noValidate>
        <div className="publicar__campos">
          <GrupoPontas r={r} muda={muda} erro={erro} />
          <GrupoQuando r={r} muda={muda} erro={erro} diaAtual={diaAtual} />
          <GrupoCarga r={r} muda={muda} erro={erro} />
          <GrupoCaminhao r={r} muda={muda} setR={setR} />

          <fieldset className="publicar__grupo cartao">
            <legend className="publicar__legenda">Na saída</legend>
            <CaixaRostoNaSaida marcada={r.rosto} aoMudar={muda('rosto')} />
          </fieldset>

          <GrupoValor r={r} muda={muda} erro={erro} />
        </div>
        <div className="publicar__resumo">
          <Resumo r={r} estado={previa} adicionalPercentual={diaAtual?.adicionalPercentual} taxa={taxa} />
          {previa.fase === 'pronta' && previa.previa.distanciaKm != null && <p className="campo__ajuda">Conta feita pelo CEP. O número do endereço pode mudar a distância em pouca coisa.</p>}
          <FimDoFormulario problema={problema} soltos={soltos} enviando={enviando} rotuloEnviar={rotuloEnviar} rotuloEnviando={rotuloEnviando} cancelarPara={cancelarPara} />
        </div>
      </form>
      <SairSemSalvar alterado={alterado && !enviando} />
    </>
  )
}

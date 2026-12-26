import { AnimatePresence, motion } from 'motion/react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Frete, StatusFrete } from '../../api/tipos'
import { useRecurso, type Recurso } from '../../api/useRecurso'
import { useTitulo } from '../../useTitulo'
import { CadastroEmAnalise } from '../../components/CadastroEmAnalise'
import { CenaVazia } from '../../components/Estrada'
import { ErroCarga, Esqueleto, Indicador, Km, Placa, StatusFreteEtiqueta, Vazio } from '../../components/ui'
import { dataCurta } from '../../formato'
import { GRUPOS, pendencias, valorDe } from '../../fretesDaEmpresa'
import { useComputador } from '../../largura'
import { useSessao } from '../../sessao'
import { transicao } from '../../movimento'
import { carregarFretes } from './carregarFretes'
import { useCadastroPendente } from './useCadastro'

const TODOS: { id: string; rotulo: string; status: StatusFrete[] | null } = { id: 'todos', rotulo: 'Todos', status: null }
const FILTROS = [TODOS, ...GRUPOS]

export function FretesEmpresa() {
  useTitulo('Fretes da empresa')
  const { conta } = useSessao()
  const computador = useComputador()
  const [params, setParams] = useSearchParams()
  const filtro = FILTROS.find((f) => f.id === params.get('filtro')) ?? FILTROS[0]

  const [estado, recarregar] = useRecurso(() => carregarFretes(conta?.empresaId), [conta?.empresaId])
  const [pendente, mudarCadastro] = useCadastroPendente(conta?.empresaId)

  const todos = estado.fase === 'pronto' ? estado.dados.fretes : []
  const visiveis = filtro.status ? todos.filter((f) => filtro.status?.includes(f.status)) : todos
  const contagem = (st: StatusFrete[] | null) => (st ? todos.filter((f) => st.includes(f.status)).length : todos.length)

  return (
    <div className="fretes-e">
      <div className="fretes-e__cabeca">
        <h1 className="titulo-pagina">Fretes</h1>
        {!pendente && <Link to="/empresa/fretes/novo" className="botao botao--primario">Publicar frete</Link>}
      </div>
      {pendente && <CadastroEmAnalise empresa={pendente} aoMudar={mudarCadastro} />}

      {estado.fase === 'pronto' && <PrecisaDeVoce fretes={todos} semPix={estado.dados.semPix} />}

      <div className="filtros" role="group" aria-label="Filtrar por situação">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" className="filtro" aria-pressed={filtro.id === f.id}
            onClick={() => setParams(f.id === 'todos' ? {} : { filtro: f.id })}>
            {filtro.id === f.id && <Indicador id="filtro" forma="fundo" />}
            {f.rotulo}
            {estado.fase === 'pronto' && <span className="filtro__n">{contagem(f.status)}</span>}
          </button>
        ))}
      </div>

      <SituacaoDaLista estado={estado} recarregar={recarregar} total={todos.length} visiveis={visiveis.length} rotulo={filtro.rotulo} verTodos={() => setParams({})} />
      {visiveis.length > 0 && (computador ? <TabelaDeFretes fretes={visiveis} /> : <ListaDeFretes fretes={visiveis} />)}
    </div>
  )
}

const rotaDe = (f: Frete) => `${f.coleta.cidade}/${f.coleta.uf} → ${f.entrega.cidade}/${f.entrega.uf}`

/** No celular, um frete por linha, inteiro clicável: na tabela, a situação e o motorista ficavam fora da tela. */
function ListaDeFretes({ fretes }: { fretes: Frete[] }) {
  return (
    <ul className="lista-linhas cartao fretes-e__lista">
      {fretes.map((f) => (
        <li key={f.id}>
          <Link to={`/empresa/fretes/${f.id}`} className="fretes-e__linha">
            <strong className="tabela__rota">{rotaDe(f)}</strong>
            <strong className="fretes-e__valor">{valorDe(f)}</strong>
            <StatusFreteEtiqueta status={f.status} visao="contratante" />
            <span className="fretes-e__data">{dataCurta(f.dataColeta)}</span>
            {f.motorista && <span className="fretes-e__quem">{f.motorista.nome}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function TabelaDeFretes({ fretes }: { fretes: Frete[] }) {
  return (
    <div className="tabela-rolagem cartao">
      <table className="tabela">
        <thead>
          <tr>
            <th scope="col">Rota</th>
            <th scope="col">Coleta</th>
            <th scope="col" className="tabela__num">Valor</th>
            <th scope="col">Situação</th>
            <th scope="col">Motorista</th>
          </tr>
        </thead>
        <tbody>
          <AnimatePresence initial={false}>
            {fretes.map((f) => (
              <motion.tr key={f.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transicao}>
                <td>
                  <div className="tabela__rota-cel">
                    <Link to={`/empresa/fretes/${f.id}`} className="tabela__rota">{rotaDe(f)}</Link>
                    {f.distanciaKm != null && <Km km={f.distanciaKm} />}
                  </div>
                </td>
                <td className="tabela__data">{dataCurta(f.dataColeta)}</td>
                <td className="tabela__num">{valorDe(f)}</td>
                <td><StatusFreteEtiqueta status={f.status} visao="contratante" /></td>
                <td>{f.motorista ? <span className="tabela__motorista">{f.motorista.nome}{f.motorista.placa && <Placa placa={f.motorista.placa} />}</span> : <span className="tabela__sub">—</span>}</td>
              </motion.tr>
            ))}
          </AnimatePresence>
        </tbody>
      </table>
    </div>
  )
}

/** O que aparece no lugar da lista: carregando, falha ou nenhum frete (no todo ou no filtro). */
function SituacaoDaLista({ estado, recarregar, total, visiveis, rotulo, verTodos }: {
  estado: Recurso<unknown>; recarregar: () => void; total: number; visiveis: number; rotulo: string; verTodos: () => void
}) {
  return (
    <>
      {estado.fase === 'carregando' && (estado.mostrarEsqueleto ? <Esqueleto linhas={6} /> : <div className="reserva-tabela" />)}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && total === 0 && (
        <Vazio titulo="Nenhum frete publicado ainda." cena={<CenaVazia coleta="doca" entrega="doca" />} acao={<Link to="/empresa/fretes/novo" className="botao botao--primario">Publicar o primeiro frete</Link>}>
          Os fretes que a empresa publicar aparecem aqui, com as propostas dos motoristas.
        </Vazio>
      )}
      {estado.fase === 'pronto' && total > 0 && visiveis === 0 && (
        <Vazio titulo={`Nada em “${rotulo}”.`} acao={<button type="button" className="botao botao--secundario" onClick={verTodos}>Ver todos</button>} />
      )}
    </>
  )
}

const POR_QUE = {
  pix: 'O motorista só carrega com o pagamento garantido.',
  propostas: 'Motoristas esperando resposta.',
  entrega: 'Dá para contestar só até o fim do prazo.',
}

/** O que está parado esperando a empresa. Cada linha leva direto à aba que resolve. Sem pendência, o bloco não aparece. */
function PrecisaDeVoce({ fretes, semPix }: { fretes: Frete[]; semPix: Set<string> }) {
  const lista = pendencias(fretes, semPix)
  if (lista.length === 0) return null
  return (
    <section className="cartao precisa" aria-labelledby="precisa-titulo">
      <h2 id="precisa-titulo" className="bloco__titulo">Precisa de você <span className="abas__n">{lista.length}</span></h2>
      <ul className="precisa__lista">
        {lista.map(({ frete: f, tipo, acao, para }) => (
          <li key={f.id}>
            <Link to={para} className="precisa__item">
              <span className="precisa__acao">{acao}</span>
              <span className="precisa__rota">{f.coleta.cidade} → {f.entrega.cidade}</span>
              <span className="precisa__por">{POR_QUE[tipo]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

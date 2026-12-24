import { useEffect, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { api, comoProblema } from '../../../api/cliente'
import type { CategoriaAntt, EnquadramentoFiscal, Habilitacao as Checklist, Motorista } from '../../../api/tipos'
import { useRecurso } from '../../../api/useRecurso'
import { Aviso, Esqueleto } from '../../../components/ui'
import { Bloco } from './Bloco'

const CATEGORIAS_ANTT: { valor: CategoriaAntt; rotulo: string }[] = [
  { valor: 'TAC', rotulo: 'TAC: transportador autônomo' },
  { valor: 'ETC', rotulo: 'ETC: empresa de transporte' },
  { valor: 'CTC', rotulo: 'CTC: cooperativa' },
]

const ENQUADRAMENTOS: { valor: EnquadramentoFiscal; rotulo: string }[] = [
  { valor: 'AUTONOMO_PF', rotulo: 'Autônomo, pessoa física' },
  { valor: 'MEI_CAMINHONEIRO', rotulo: 'MEI Caminhoneiro' },
  { valor: 'EMPRESA', rotulo: 'Empresa (CNPJ)' },
]

/*
 * O que a ANTT pede para transportar carga de empresa: o checklist vem pronto da API (documentos do cofre,
 * categoria, chave Pix e rosto). Daqui o motorista só declara a categoria do RNTRC e como recebe.
 */
export function Habilitacao({ motorista, aoMudar }: { motorista: Motorista; aoMudar: () => void }) {
  const [estado, recarregar] = useRecurso(() => api<Checklist>('GET', `/api/motoristas/${motorista.id}/habilitacao`), [motorista.id])
  const { hash } = useLocation()
  // Quem chega pelo frete que não pôde fechar cai direto aqui, e não no topo do Perfil.
  useEffect(() => {
    if (hash === '#habilitacao' && estado.fase === 'pronto') document.getElementById('t-habilitacao')?.scrollIntoView({ block: 'start' })
  }, [hash, estado.fase])
  const pendentes = estado.fase === 'pronto' ? estado.dados.requisitos.filter((r) => !r.atendido).length : 0
  return (
    <Bloco id="t-habilitacao" titulo="Habilitação ANTT">
      <p className="frete-c__texto--menor">Frete de empresa só fecha com tudo em dia. Carreto de pessoa física não pede esta lista.</p>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <Esqueleto linhas={5} />}
      {estado.fase === 'pronto' && (
        <>
          <p className={estado.dados.habilitado ? 'perfil-m__ok' : 'perfil-m__pendente'} aria-live="polite">
            {estado.dados.habilitado ? 'Habilitado para frete de empresa' : `${pendentes} ${pendentes === 1 ? 'item pendente' : 'itens pendentes'}`}
          </p>
          <ul className="perfil-m__lista">
            {estado.dados.requisitos.map((r) => (
              <li key={r.codigo} className="perfil-m__linha">
                <span>{r.rotulo}</span>
                <span className={r.atendido ? 'perfil-m__ok' : 'perfil-m__pendente'}>{r.atendido ? 'Em dia' : 'Pendente'}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Regulatorio motorista={motorista} aoSalvar={() => { recarregar(); aoMudar() }} />
    </Bloco>
  )
}

function Regulatorio({ motorista, aoSalvar }: { motorista: Motorista; aoSalvar: () => void }) {
  const [categoria, setCategoria] = useState<CategoriaAntt | ''>(motorista.categoriaAntt ?? '')
  const [enquadramento, setEnquadramento] = useState<EnquadramentoFiscal | ''>(motorista.enquadramentoFiscal ?? '')
  const [estado, setEstado] = useState<'parado' | 'salvando' | 'salvo'>('parado')
  const [erro, setErro] = useState<string | null>(null)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!categoria || !enquadramento) return setErro('Escolha a categoria do RNTRC e como você recebe.')
    setErro(null)
    setEstado('salvando')
    try {
      await api('PUT', `/api/motoristas/${motorista.id}/regulatorio`, { categoriaAntt: categoria, enquadramentoFiscal: enquadramento })
      setEstado('salvo')
      aoSalvar()
    } catch (falha) {
      setErro(comoProblema(falha).detail)
      setEstado('parado')
    }
  }

  return (
    <form className="perfil-m__form" onSubmit={salvar} noValidate>
      <div className="campo">
        <label htmlFor="categoriaAntt" className="campo__rotulo">Categoria no RNTRC</label>
        <select id="categoriaAntt" className="campo__entrada" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaAntt)}>
          <option value="" disabled>Escolha</option>
          {CATEGORIAS_ANTT.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
        </select>
      </div>
      <div className="campo">
        <label htmlFor="enquadramento" className="campo__rotulo">Como você recebe</label>
        <select id="enquadramento" className="campo__entrada" value={enquadramento} onChange={(e) => setEnquadramento(e.target.value as EnquadramentoFiscal)}>
          <option value="" disabled>Escolha</option>
          {ENQUADRAMENTOS.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
        </select>
      </div>
      {erro && <Aviso tom="perigo" titulo="Não deu para salvar">{erro}</Aviso>}
      {estado === 'salvo' && <p className="perfil-m__ok" role="status">Salvo.</p>}
      <button type="submit" className="botao botao--secundario" disabled={estado === 'salvando'}>{estado === 'salvando' ? 'Salvando…' : 'Salvar'}</button>
    </form>
  )
}

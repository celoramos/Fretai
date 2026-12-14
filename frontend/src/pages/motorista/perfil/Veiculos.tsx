import { type FormEvent, useState } from 'react'
import { api, comoProblema } from '../../../api/cliente'
import type { CategoriaVeiculo, NovoVeiculo, Veiculo } from '../../../api/tipos'
import { CARROCERIAS, CATEGORIAS, ORDEM_CATEGORIAS, TIPOS_CAMINHAO } from '../../../formato'
import { Bloco } from './Bloco'

const PLACA = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/
const PLACA_INVALIDA = 'Placa inválida. Use o formato ABC1234 ou ABC1D23.'

/** Os veículos do motorista: a lista, o cadastro de um novo e os dados de caminhão que o frete de empresa pede. */
export function Veiculos({ motoristaId, veiculos, aoMudar }: { motoristaId: string; veiculos: Veiculo[]; aoMudar: () => void }) {
  const [novo, setNovo] = useState(false)
  return (
    <Bloco id="t-veic" titulo="Veículos">
      {veiculos.length === 0 && <p className="frete-c__texto">Cadastre um veículo para poder aceitar fretes.</p>}
      {veiculos.length > 0 && <ul className="perfil-m__lista">{veiculos.map((v) => <LinhaVeiculo key={v.id} motoristaId={motoristaId} veiculo={v} aoMudar={aoMudar} />)}</ul>}
      {novo
        ? <NovoVeiculoForm motoristaId={motoristaId} aoSalvar={() => { setNovo(false); aoMudar() }} aoCancelar={() => setNovo(false)} />
        : <button type="button" className="botao botao--secundario" onClick={() => setNovo(true)}>Adicionar veículo</button>}
    </Bloco>
  )
}

function LinhaVeiculo({ motoristaId, veiculo: v, aoMudar }: { motoristaId: string; veiculo: Veiculo; aoMudar: () => void }) {
  const [fase, setFase] = useState<'parado' | 'confirmar' | 'enviando' | 'completar'>('parado')
  const [erro, setErro] = useState<string | null>(null)
  const incompleto = v.categoria === 'CAMINHAO' && (!v.tipo || !v.carroceria || !v.numeroEixos)

  async function remover() {
    setFase('enviando')
    setErro(null)
    try {
      await api('DELETE', `/api/motoristas/${motoristaId}/veiculos/${v.id}`)
      aoMudar()
    } catch (falha) {
      setErro(comoProblema(falha).detail)
      setFase('parado')
    }
  }

  return (
    <li className="perfil-m__veiculo">
      <div className="perfil-m__linha">
        <span className="quem__texto"><strong>{v.modelo ?? CATEGORIAS[v.categoria].nome}</strong><span>{CATEGORIAS[v.categoria].nome} <span className="placa-mono">{v.placa}</span></span></span>
        {fase === 'confirmar' ? (
          <span className="perfil-m__acoes">
            <button type="button" className="botao botao--perigo" onClick={remover}>Remover {v.placa}</button>
            <button type="button" className="botao botao--fantasma" onClick={() => setFase('parado')}>Manter</button>
          </span>
        ) : (
          <button type="button" className="botao botao--fantasma" disabled={fase === 'enviando'} onClick={() => setFase('confirmar')} aria-label={`Remover o veículo ${v.placa}`}>
            {fase === 'enviando' ? 'Removendo…' : 'Remover'}
          </button>
        )}
      </div>
      {erro && <p className="campo__erro" role="alert">{erro}</p>}
      {incompleto && fase !== 'completar' && (
        <button type="button" className="botao botao--fantasma perfil-m__completar" onClick={() => setFase('completar')}>Completar dados do caminhão</button>
      )}
      {fase === 'completar' && <DadosCaminhao motoristaId={motoristaId} veiculo={v} aoSalvar={aoMudar} aoCancelar={() => setFase('parado')} />}
    </li>
  )
}

function NovoVeiculoForm({ motoristaId, aoSalvar, aoCancelar }: { motoristaId: string; aoSalvar: () => void; aoCancelar: () => void }) {
  const [categoria, setCategoria] = useState<CategoriaVeiculo>('VAN')
  const [modelo, setModelo] = useState('')
  const [placa, setPlaca] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    const p = placa.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (!PLACA.test(p)) return setErro(PLACA_INVALIDA)
    setEnviando(true)
    const pedido: NovoVeiculo = { placa: p, categoria, modelo: modelo.trim() || null, rastreador: false }
    try {
      await api('POST', `/api/motoristas/${motoristaId}/veiculos`, pedido)
      aoSalvar()
    } catch (falha) {
      const pr = comoProblema(falha)
      setErro(pr.erros?.placa ?? pr.detail)
      setEnviando(false)
    }
  }

  return (
    <form className="perfil-m__form perfil-m__novo" onSubmit={salvar} noValidate aria-label="Novo veículo">
      <div className="campo">
        <label htmlFor="novoCategoria" className="campo__rotulo">Tipo</label>
        <select id="novoCategoria" className="campo__entrada" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaVeiculo)}>
          {ORDEM_CATEGORIAS.map((c) => <option key={c} value={c}>{CATEGORIAS[c].nome}</option>)}
        </select>
      </div>
      <div className="perfil-m__par">
        <div className="campo">
          <label htmlFor="novoModelo" className="campo__rotulo">Modelo</label>
          <input id="novoModelo" className="campo__entrada" maxLength={60} placeholder="Ex.: Fiat Fiorino" value={modelo} onChange={(e) => setModelo(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="novaPlaca" className="campo__rotulo">Placa</label>
          <input id="novaPlaca" className="campo__entrada campo__entrada--placa" maxLength={8} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="ABC1D23"
            value={placa} onChange={(e) => setPlaca(e.target.value)} aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'novaPlaca-erro' : undefined} />
          {erro && <p id="novaPlaca-erro" className="campo__erro" role="alert">{erro}</p>}
        </div>
      </div>
      <p className="frete-c__texto--menor">Carro de passeio e moto não fazem frete no Fretaí.</p>
      <div className="perfil-m__acoes">
        <button type="submit" className="botao botao--primario" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar veículo'}</button>
        <button type="button" className="botao botao--fantasma" onClick={aoCancelar}>Cancelar</button>
      </div>
    </form>
  )
}

/** Os dados que o frete de empresa exige do caminhão: RNTRC, tipo, carroceria, eixos e rastreador. */
function DadosCaminhao({ motoristaId, veiculo: v, aoSalvar, aoCancelar }: { motoristaId: string; veiculo: Veiculo; aoSalvar: () => void; aoCancelar: () => void }) {
  const [rntrc, setRntrc] = useState('')
  const [tipo, setTipo] = useState(v.tipo ?? 'TRES_QUARTOS')
  const [carroceria, setCarroceria] = useState(v.carroceria ?? 'BAU')
  const [eixos, setEixos] = useState(v.numeroEixos ?? TIPOS_CAMINHAO.find((t) => t.valor === tipo)?.eixos ?? 2)
  const [rastreador, setRastreador] = useState(v.rastreador)
  const [capacidade, setCapacidade] = useState(v.capacidadeKg != null ? String(v.capacidadeKg) : '')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setEnviando(true)
    const pedido: NovoVeiculo = { placa: v.placa, categoria: 'CAMINHAO', modelo: v.modelo, rntrc: rntrc.trim() || null, tipo, carroceria, numeroEixos: eixos, rastreador, capacidadeKg: capacidade ? Number(capacidade) : null }
    try {
      await api('PUT', `/api/motoristas/${motoristaId}/veiculos/${v.id}`, pedido)
      aoSalvar()
    } catch (falha) {
      setErro(comoProblema(falha).detail)
      setEnviando(false)
    }
  }

  return (
    <form className="perfil-m__form perfil-m__novo" onSubmit={salvar} noValidate aria-label={`Dados do caminhão ${v.placa}`}>
      <div className="perfil-m__par">
        <div className="campo">
          <label htmlFor={`rntrc-${v.id}`} className="campo__rotulo">RNTRC</label>
          <input id={`rntrc-${v.id}`} className="campo__entrada" inputMode="numeric" maxLength={9} value={rntrc} onChange={(e) => setRntrc(e.target.value.replace(/\D/g, ''))} placeholder="045821937" />
        </div>
        <div className="campo">
          <label htmlFor={`tipo-${v.id}`} className="campo__rotulo">Tipo</label>
          <select id={`tipo-${v.id}`} className="campo__entrada" value={tipo}
            onChange={(e) => { setTipo(e.target.value); setEixos(TIPOS_CAMINHAO.find((t) => t.valor === e.target.value)?.eixos ?? eixos) }}>
            {TIPOS_CAMINHAO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor={`carroceria-${v.id}`} className="campo__rotulo">Carroceria</label>
          <select id={`carroceria-${v.id}`} className="campo__entrada" value={carroceria} onChange={(e) => setCarroceria(e.target.value)}>
            {CARROCERIAS.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor={`eixos-${v.id}`} className="campo__rotulo">Eixos</label>
          <select id={`eixos-${v.id}`} className="campo__entrada" value={eixos} onChange={(e) => setEixos(Number(e.target.value))}>
            {[2, 3, 4, 5, 6, 7, 8, 9].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>
      <div className="campo">
        <label htmlFor={`capacidade-${v.id}`} className="campo__rotulo">Capacidade (kg)</label>
        <input id={`capacidade-${v.id}`} className="campo__entrada" inputMode="numeric" maxLength={5} placeholder="14000" value={capacidade}
          onChange={(e) => setCapacidade(e.target.value.replace(/\D/g, ''))} aria-describedby={`capacidade-${v.id}-dica`} />
        <p id={`capacidade-${v.id}-dica`} className="campo__ajuda">Como no CRLV. A estadia conta pela capacidade, não pelo peso levado.</p>
      </div>
      <label className="opcao"><input type="checkbox" checked={rastreador} onChange={(e) => setRastreador(e.target.checked)} /><span>Tem rastreador</span></label>
      {erro && <p className="campo__erro" role="alert">{erro}</p>}
      <div className="perfil-m__acoes">
        <button type="submit" className="botao botao--primario" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar dados do caminhão'}</button>
        <button type="button" className="botao botao--fantasma" onClick={aoCancelar}>Cancelar</button>
      </div>
    </form>
  )
}

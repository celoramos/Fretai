import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, comoProblema } from '../../api/cliente'
import type { EmpresaPendente, Problema } from '../../api/tipos'
import { useRecurso } from '../../api/useRecurso'
import { Aviso, ErroCarga, Esqueleto, Vazio } from '../../components/ui'
import { cnpj, dataHora, telefone, TIPO_EMPRESA } from '../../formato'
import { useTitulo } from '../../useTitulo'
import { ConfirmacaoNaFila, RecusaNaFila } from './AcoesDaFila'

type Saida = 'aprovada' | 'recusada'

/*
 * Empresa nova só publica depois daqui. A Receita diz que o CNPJ está ativo, mas não que quem cadastrou é da
 * empresa: o admin confere isso com a própria empresa, por um telefone que não veio do cadastro.
 */
export function EmpresasAdmin() {
  useTitulo('Empresas para aprovar')
  const [estado, recarregar] = useRecurso(() => api<EmpresaPendente[]>('GET', '/api/empresas/pendentes'), [])
  const [saidas, setSaidas] = useState<{ id: string; saida: Saida }[]>([])
  const fila = estado.fase === 'pronto' ? estado.dados.filter((e) => !saidas.some((s) => s.id === e.id)) : []
  const quantas = (saida: Saida) => saidas.filter((s) => s.saida === saida).length

  return (
    <div className="fila">
      <header className="fila__cabeca">
        <h1 className="titulo-pagina">Empresas para aprovar</h1>
        <p className="detalhe">Da mais antiga para a mais nova. A Receita confirma que o CNPJ está ativo, mas não quem fez o cadastro. Ligue para a empresa num telefone que você achou fora daqui e pergunte se a pessoa é de lá. Aprovada, ela passa a publicar fretes. Recusada, ela lê o motivo e pode pedir outra análise.</p>
      </header>
      <div className="perfil__estado" aria-live="polite">
        {(['aprovada', 'recusada'] as const).map((s) => quantas(s) > 0 && (
          <p key={s} className="perfil__ok">{quantas(s) === 1 ? `1 empresa ${s}.` : `${quantas(s)} empresas ${s}s.`}</p>
        ))}
      </div>
      {estado.fase === 'carregando' && estado.mostrarEsqueleto && <><Esqueleto linhas={3} /><Esqueleto linhas={3} /></>}
      {estado.fase === 'erro' && <ErroCarga problema={estado.problema} tentarDeNovo={recarregar} />}
      {estado.fase === 'pronto' && fila.length === 0 && (
        <Vazio titulo="Nenhuma empresa esperando.">Quando uma empresa se cadastrar, ela entra aqui.</Vazio>
      )}
      {fila.length > 0 && (
        <ul className="fila__lista">
          {fila.map((e) => <ItemEmpresa key={e.id} item={e} aoSair={(saida) => setSaidas((v) => [...v, { id: e.id, saida }])} />)}
        </ul>
      )}
    </div>
  )
}

function DadosDaEmpresa({ item }: { item: EmpresaPendente }) {
  const { responsavel } = item
  return (
    <div className="fila__dados">
      <p className="fila__titulo">{item.razaoSocial}</p>
      <p>CNPJ {cnpj(item.cnpj)}{item.nomeFantasia && ` · ${item.nomeFantasia}`}</p>
      <p>{TIPO_EMPRESA[item.tipo]} · Telefone informado: {telefone(item.telefone)}</p>
      <p>Cadastro feito por {responsavel.nome}, CPF {responsavel.cpfMascarado}, {responsavel.email}, {telefone(responsavel.telefone)}</p>
      <p className="detalhe">Na fila desde {dataHora(item.naFilaDesde)}</p>
    </div>
  )
}

function ItemEmpresa({ item, aoSair }: { item: EmpresaPendente; aoSair: (saida: Saida) => void }) {
  const [modo, setModo] = useState<'parado' | 'aprovar' | 'recusar'>('parado')
  const [motivo, setMotivo] = useState('')
  const [ocupado, setOcupado] = useState<Saida | null>(null)
  const [problema, setProblema] = useState<Problema | null>(null)
  const pergunta = useRef<HTMLParagraphElement>(null)
  const campoMotivo = useRef<HTMLTextAreaElement>(null)
  // A pergunta e o motivo abrem no lugar dos botões: o foco vai para eles, para o leitor de tela ler o que mudou.
  useEffect(() => {
    if (modo === 'aprovar') pergunta.current?.focus()
    if (modo === 'recusar') campoMotivo.current?.focus()
  }, [modo])

  async function decidir(saida: Saida, corpo?: { motivo: string }) {
    setOcupado(saida)
    setProblema(null)
    try {
      await api('POST', `/api/empresas/${item.id}/${saida === 'aprovada' ? 'aprovacao' : 'recusa'}`, corpo)
      aoSair(saida)
    } catch (falha) {
      setProblema(comoProblema(falha))
      setOcupado(null)
      if (saida === 'recusada') requestAnimationFrame(() => campoMotivo.current?.focus())
    }
  }

  function recusar(e: FormEvent) {
    e.preventDefault()
    decidir('recusada', { motivo: motivo.trim() })
  }

  const voltar = () => { setModo('parado'); setProblema(null) }
  const erroMotivo = problema?.erros?.motivo
  const idMotivo = `motivo-empresa-${item.id}`
  return (
    <li className="cartao fila__item">
      <DadosDaEmpresa item={item} />
      <div className="fila__fim" aria-live="polite">
        {problema && !erroMotivo && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
        {modo === 'aprovar' && (
          <ConfirmacaoNaFila refPergunta={pergunta} rotulo="Confirmar aprovação" rotuloEnviando="Aprovando…"
            ocupado={ocupado != null} confirmando={ocupado === 'aprovada'} confirmar={() => decidir('aprovada')} voltar={voltar}
            pergunta={`Aprove só se a empresa confirmou que ${item.responsavel.nome} é de lá. Ela passa a publicar fretes na hora, e não há como desfazer por aqui.`} />
        )}
        {modo === 'recusar' && (
          <RecusaNaFila idMotivo={idMotivo} refMotivo={campoMotivo} motivo={motivo} mudarMotivo={setMotivo} erro={erroMotivo}
            ajuda="A empresa lê isto na tela de fretes e pode pedir outra análise." exemplo="A empresa não reconhece este cadastro."
            rotulo="Recusar empresa" ocupado={ocupado != null} recusando={ocupado === 'recusada'} recusar={recusar} voltar={voltar} />
        )}
        {modo === 'parado' && (
          <div className="fila__acoes">
            <button type="button" className="botao botao--primario" onClick={() => setModo('aprovar')}>Aprovar</button>
            <button type="button" className="botao botao--fantasma" onClick={() => setModo('recusar')}>Recusar</button>
          </div>
        )}
      </div>
    </li>
  )
}

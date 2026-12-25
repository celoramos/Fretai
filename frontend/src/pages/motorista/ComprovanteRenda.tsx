import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, comoProblema } from '../../api/cliente'
import type { ComprovanteRenda as Comprovante } from '../../api/tipos'
import { Aviso, Cartao, Vazio } from '../../components/ui'
import { contar, reaisCentavos } from '../../formato'
import { useSessao } from '../../sessao'
import { useTitulo } from '../../useTitulo'

const PERIODOS = [3, 6, 12] as const
const FUSO = 'America/Sao_Paulo'

/** "2026-12", no fuso do Fretaí: é o mês que a API usa para contar cada parcela. */
function mesAtual(recuar = 0) {
  const [a, m] = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 - recuar, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

const dataBr = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR')
const nomeDoMes = (mes: string) => new Date(`${mes}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

/** No Extrato: escolhe o período e emite. O comprovante abre numa página própria, pronta para imprimir. */
export function GerarComprovante() {
  const { conta } = useSessao()
  const navegar = useNavigate()
  const [meses, setMeses] = useState<number>(6)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function gerar() {
    setEnviando(true)
    setErro(null)
    try {
      const comprovante = await api<Comprovante>('POST', `/api/motoristas/${conta?.usuarioId}/comprovantes-renda`, { de: mesAtual(meses - 1), ate: mesAtual() })
      navegar('/motorista/comprovante-renda', { state: comprovante })
    } catch (falha) {
      setErro(comoProblema(falha).detail)
      setEnviando(false)
    }
  }

  return (
    <Cartao id="titulo-comprovante" titulo="Comprovante de renda">
      <p className="detalhe">Para banco, financeira ou seguro: o que caiu na sua chave Pix, mês a mês, com um código que eles conferem no site do Fretaí.</p>
      <div className="busca-m__raios" role="group" aria-label="Período do comprovante">
        {PERIODOS.map((n) => <button key={n} type="button" className="busca-m__raio" aria-pressed={meses === n} onClick={() => setMeses(n)}>{n} meses</button>)}
      </div>
      {erro && <Aviso tom="perigo" titulo="Não deu para gerar">{erro}</Aviso>}
      <button type="button" className="botao botao--secundario" disabled={enviando} onClick={gerar}>{enviando ? 'Gerando…' : 'Gerar comprovante'}</button>
    </Cartao>
  )
}

/*
 * O comprovante, do jeito que sai no papel: o menu some na impressão e o "salvar como PDF" do navegador
 * vira o arquivo. Chega pelo state da navegação; recarregar a página pede para gerar de novo.
 */
export function ComprovanteRenda() {
  useTitulo('Comprovante de renda')
  const c = useLocation().state as Comprovante | null
  if (!c) {
    return (
      <Vazio titulo="Gere o comprovante pelo Extrato." acao={<Link to="/motorista/extrato" className="botao botao--primario">Ir para o Extrato</Link>}>
        O comprovante abre logo depois de gerado. Cada um tem o seu código de conferência.
      </Vazio>
    )
  }
  const conferir = `${window.location.origin}/verificar-renda?codigo=${c.codigo}`
  return (
    <article className="comprovante">
      <div className="comprovante__acoes so-na-tela">
        <Link to="/motorista/extrato" className="voltar">Extrato</Link>
        <button type="button" className="botao botao--primario" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>
      </div>
      <header className="comprovante__topo">
        <p className="comprovante__marca">Fretaí</p>
        <h1 className="comprovante__titulo">Comprovante de renda</h1>
        <p>{c.nome} · CPF {c.cpf}</p>
        <p>De {dataBr(c.periodoInicio)} a {dataBr(c.periodoFim)}</p>
      </header>

      <dl className="ficha comprovante__resumo">
        <div><dt>Total recebido</dt><dd>R$&nbsp;{reaisCentavos(c.total)}</dd></div>
        <div><dt>Média mensal</dt><dd>R$&nbsp;{reaisCentavos(c.mediaMensal)}</dd></div>
        <div><dt>Fretes</dt><dd>{c.fretes}</dd></div>
      </dl>

      <table className="comprovante__tabela">
        <caption>Por mês</caption>
        <thead><tr><th scope="col">Mês</th><th scope="col">Fretes</th><th scope="col">Recebido</th></tr></thead>
        <tbody>
          {c.meses.map((m) => (
            <tr key={m.mes}><th scope="row">{nomeDoMes(m.mes)}</th><td>{m.fretes}</td><td>R$&nbsp;{reaisCentavos(m.total)}</td></tr>
          ))}
        </tbody>
      </table>

      {c.linhas.length > 0 && (
        <table className="comprovante__tabela">
          <caption>Transferências para a chave Pix</caption>
          <thead><tr><th scope="col">Data</th><th scope="col">Frete</th><th scope="col">Parcela</th><th scope="col">Valor</th></tr></thead>
          <tbody>
            {c.linhas.map((l) => (
              <tr key={`${l.freteId}-${l.parcela}`}><td>{dataBr(l.data)}</td><td>{l.rota}</td><td>{l.parcela}</td><td>R$&nbsp;{reaisCentavos(l.valor)}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      <footer className="comprovante__rodape">
        <p>Adiantamentos, saldos e estadias de frete transferidos pelo Fretaí à chave Pix do motorista ({contar(c.fretes, 'frete', 'fretes')} no período). Cada parcela conta no mês em que caiu.</p>
        <p>Código de conferência: <strong className="comprovante__codigo">{c.codigo}</strong></p>
        <p>Confira em {conferir}</p>
        <p>Emitido em {new Date(c.emitidoEm).toLocaleString('pt-BR', { timeZone: FUSO })}</p>
      </footer>
    </article>
  )
}

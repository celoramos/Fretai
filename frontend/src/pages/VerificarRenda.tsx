import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, comoProblema } from '../api/cliente'
import type { Problema, VerificacaoComprovante } from '../api/tipos'
import { Marca } from '../components/Marca'
import { Aviso, Campo } from '../components/ui'
import { reaisCentavos } from '../formato'
import { useTitulo } from '../useTitulo'

/** O alfabeto do código (ComprovanteRenda na API): sem 0, 1, I, L e O. */
const FORA_DO_CODIGO = /[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g
const limpar = (s: string) => s.toUpperCase().replace(FORA_DO_CODIGO, '').slice(0, 12)
/** Como está no papel: XXXX-XXXX-XXXX. */
const agrupar = (c: string) => c.match(/.{1,4}/g)?.join('-') ?? ''
const dataBr = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR')

/*
 * Quem recebeu um comprovante de renda (banco, financeira, seguradora) confere aqui, sem conta no Fretaí,
 * se o papel é verdadeiro: o total e o período têm de bater com o impresso.
 */
export function VerificarRenda() {
  useTitulo('Conferir comprovante de renda')
  const [params] = useSearchParams()
  const [codigo, setCodigo] = useState(limpar(params.get('codigo') ?? ''))
  const [enviando, setEnviando] = useState(false)
  const [problema, setProblema] = useState<Problema | null>(null)
  const [achado, setAchado] = useState<VerificacaoComprovante | null>(null)

  async function conferir(e: FormEvent) {
    e.preventDefault()
    setProblema(null)
    setAchado(null)
    if (codigo.length !== 12) {
      setProblema({ title: '', detail: '', status: 400, erros: { codigo: 'O código tem 12 letras e números. Confira o rodapé do comprovante.' } })
      return
    }
    setEnviando(true)
    try {
      setAchado(await api<VerificacaoComprovante>('GET', `/api/comprovantes-renda/${codigo}`))
    } catch (falha) {
      setProblema(comoProblema(falha))
    } finally {
      setEnviando(false)
    }
  }

  const erro = problema?.erros?.codigo
  return (
    <div className="legal">
      <header className="legal__topo">
        <Link to="/" className="legal__marca" aria-label="Fretaí, entrar no app"><Marca /></Link>
      </header>
      <main className="legal__texto contestar" id="conteudo">
        <h1>Conferir comprovante de renda</h1>
        <p>Digite o código impresso no rodapé do comprovante. Se ele for do Fretaí, o nome, o período e o total aparecem aqui: têm de bater com o papel.</p>
        <form className="cartao contestar__form" onSubmit={conferir} noValidate>
          <Campo id="codigo" rotulo="Código de conferência" erro={erro}>
            <input id="codigo" className="campo__entrada contestar__codigo contestar__codigo--longo" maxLength={14} autoCapitalize="characters" spellCheck={false}
              value={agrupar(codigo)} onChange={(e) => setCodigo(limpar(e.target.value))} placeholder="K7M2-P9QA-X4TB"
              aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'codigo-erro' : undefined} />
          </Campo>
          <div aria-live="polite">
            {problema && !erro && <Aviso tom="perigo" titulo={problema.title}>{problema.detail}</Aviso>}
            {achado && (
              <dl className="ficha">
                <div><dt>Motorista</dt><dd>{achado.nome} · CPF {achado.cpfMascarado}</dd></div>
                <div><dt>Período</dt><dd>{dataBr(achado.periodoInicio)} a {dataBr(achado.periodoFim)}</dd></div>
                <div><dt>Total recebido</dt><dd>R$&nbsp;{reaisCentavos(achado.total)} em {achado.fretes} {achado.fretes === 1 ? 'frete' : 'fretes'}</dd></div>
                <div><dt>Emitido em</dt><dd>{new Date(achado.emitidoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</dd></div>
              </dl>
            )}
          </div>
          <button type="submit" className="botao botao--primario" disabled={enviando}>{enviando ? 'Conferindo…' : 'Conferir'}</button>
        </form>
      </main>
      <footer className="legal__rodape">
        <Link to="/privacidade">Privacidade</Link>
        <Link to="/termos">Termos de uso</Link>
        <Link to="/">Abrir o app</Link>
      </footer>
    </div>
  )
}

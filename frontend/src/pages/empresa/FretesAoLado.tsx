import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Link, Outlet, useParams } from 'react-router-dom'
import { StatusFreteEtiqueta } from '../../components/ui'
import { dataCurta } from '../../formato'
import { emGrupos, pendenciaDe } from '../../fretesDaEmpresa'
import { useCabeListaAoLado } from '../../largura'
import { useSessao } from '../../sessao'
import { carregarFretes, type FretesDaEmpresa } from './carregarFretes'
import type { ContextoDaLista } from './listaAoLado'

/**
 * O detalhe do frete com a lista dos outros ao lado, para passar de um a outro sem voltar. Só onde sobra
 * largura para as duas coisas; nas telas menores, só o detalhe, com o caminho de volta dele.
 */
export function FretesAoLado() {
  const { id = '' } = useParams()
  const cabe = useCabeListaAoLado()
  const [versao, setVersao] = useState(0)
  const aoMudarFrete = useCallback(() => setVersao((v) => v + 1), [])

  // Trocar de frete na lista começa do topo do frete novo, não do meio do anterior.
  useEffect(() => {
    // Com chaves: no Chrome atual o scrollTo devolve uma Promise, e o React a tomaria pela limpeza do efeito.
    window.scrollTo({ top: 0 })
  }, [id])

  const detalhe = (
    <motion.div key={id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="ao-lado__detalhe">
      <Outlet context={{ aoMudarFrete } satisfies ContextoDaLista} />
    </motion.div>
  )
  return (
    <div className={cabe ? 'ao-lado' : undefined}>
      {cabe && <ListaAoLado atual={id} versao={versao} />}
      {detalhe}
    </div>
  )
}

function ListaAoLado({ atual, versao }: { atual: string; versao: number }) {
  const { conta } = useSessao()
  const empresaId = conta?.empresaId
  // Enquanto recarrega, a lista de antes continua na tela; se falhar, também: ela é um atalho, o frete aberto é o assunto.
  const [dados, setDados] = useState<FretesDaEmpresa | null>(null)
  useEffect(() => {
    let vivo = true
    carregarFretes(empresaId).then((d) => vivo && setDados(d)).catch(() => undefined)
    return () => {
      vivo = false
    }
  }, [empresaId, versao])

  // Numa lista longa, o frete aberto pode nascer fora da vista.
  const lista = useRef<HTMLDivElement>(null)
  const pronta = dados != null
  useEffect(() => {
    const caixa = lista.current
    const linha = caixa?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!caixa || !linha) return
    const [c, l] = [caixa.getBoundingClientRect(), linha.getBoundingClientRect()]
    if (l.top < c.top || l.bottom > c.bottom) caixa.scrollTop += l.top - c.top - c.height / 3
  }, [pronta, atual])

  return (
    <nav className="ao-lado__lista" aria-label="Seus fretes">
      <Link to="/empresa" className="voltar">Todos os fretes</Link>
      <div ref={lista} className="ao-lado__rolagem">
        {dados && emGrupos(dados.fretes).map((g) => (
          <section key={g.id} aria-labelledby={`grupo-${g.id}`}>
            <h2 id={`grupo-${g.id}`} className="ao-lado__grupo">{g.rotulo} <span className="ao-lado__n">{g.fretes.length}</span></h2>
            <ul>
              {g.fretes.map((f) => {
                const pendencia = pendenciaDe(f, dados.semPix)
                return (
                  <li key={f.id}>
                    <Link to={pendencia?.para ?? `/empresa/fretes/${f.id}`} className="ao-lado__frete" aria-current={f.id === atual ? 'page' : undefined}>
                      <strong className="ao-lado__rota">{f.coleta.cidade} para {f.entrega.cidade}</strong>
                      {pendencia ? <span className="ao-lado__acao">{pendencia.acao}</span> : <StatusFreteEtiqueta status={f.status} visao="contratante" />}
                      <span className="ao-lado__data">{dataCurta(f.dataColeta)}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  )
}

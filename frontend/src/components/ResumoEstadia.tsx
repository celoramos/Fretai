import { type ReactNode, useEffect, useState } from 'react'
import type { Estadia } from '../api/tipos'
import { contaDaParada, duracao } from '../estadia'
import { horaMinuto, reaisCentavos } from '../formato'

const ROTULO = { coleta: 'Na coleta', entrega: 'Na entrega' } as const
const PASSO_MS = 30_000

/** O relógio da tela: anda a cada 30 s só enquanto alguém está parado. */
function useAgora(ativo: boolean) {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    if (!ativo) return
    const t = setInterval(() => setAgora(Date.now()), PASSO_MS)
    return () => clearInterval(t)
  }, [ativo])
  return agora
}

/** Tempo parado na coleta ou na entrega e quanto já deu de estadia. Para o motorista e para quem contratou. */
export function ParadaDaEstadia({ estadia, onde }: { estadia: Estadia; onde: 'coleta' | 'entrega' }) {
  const p = estadia[onde]
  const agora = useAgora(p != null && p.saida == null)
  if (!p) return null
  const c = contaDaParada(p, estadia, agora)
  return (
    <div className="estadia">
      <p className="estadia__linha">
        <strong>{ROTULO[onde]}:</strong> chegou {horaMinuto(p.chegada)}{p.saida ? `, saiu ${horaMinuto(p.saida)}` : ''} · {duracao(c.minutos)} parado
      </p>
      <p className={c.horas > 0 ? 'estadia__valor estadia__valor--cobrando' : 'estadia__valor'}>{textoDoValor(c, p.saida != null, estadia.franquiaHoras ?? 5)}</p>
    </div>
  )
}

function textoDoValor(c: ReturnType<typeof contaDaParada>, saiu: boolean, livres: number) {
  if (c.horas === 0) return saiu ? 'Dentro das horas livres: sem estadia.' : `${livres} h livres: a estadia começa às ${horaMinuto(c.comecaEm)}.`
  const valor = c.valor == null ? '' : ` · R$\u00a0${reaisCentavos(c.valor)}`
  return `Estadia: ${c.horas} h${valor}${saiu ? '' : ' até agora'}`
}

/** As duas paradas e a regra, para quem contratou. children: o pagamento, depois da entrega. */
export function ResumoEstadia({ estadia, children }: { estadia: Estadia; children?: ReactNode }) {
  return (
    <section className="estadia-resumo" aria-labelledby="estadia-titulo">
      <h3 id="estadia-titulo" className="estadia-resumo__titulo">Estadia</h3>
      <ParadaDaEstadia estadia={estadia} onde="coleta" />
      <ParadaDaEstadia estadia={estadia} onde="entrega" />
      <BaseDaConta estadia={estadia} />
      {children}
    </section>
  )
}

/** De onde vem o valor: a lei, a capacidade e, quando é o caso, por que a conta está por baixo. */
export function BaseDaConta({ estadia }: { estadia: Estadia }) {
  if (estadia.capacidadeKg == null || estadia.valorToneladaHora == null) {
    return <p className="frete-c__texto--menor">Sem a capacidade do veículo nem o peso da carga, o Fretaí mostra só o tempo parado.</p>
  }
  const toneladas = (estadia.capacidadeKg / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  return (
    <p className="frete-c__texto--menor">
      Lei 11.442/2007: depois de {estadia.franquiaHoras ?? 5} h, R$&nbsp;{reaisCentavos(estadia.valorToneladaHora)} por tonelada por hora ou fração, sobre {toneladas} t
      {estadia.baseCapacidade === 'PESO_DA_CARGA' ? ' (o peso da carga: sem a capacidade do caminhão no perfil, a conta fica abaixo do que a lei garante)' : ''}.
    </p>
  )
}

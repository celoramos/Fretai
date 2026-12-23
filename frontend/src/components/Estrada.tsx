import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import type { Endereco, EventoFrete, Pagamento } from '../api/tipos'
import { cenaDoFrete, type Cena, dinheiroDaEstrada, etapaDe, type FreteNaEstrada, marcosDaEstrada, type Parte, type Visao } from '../estrada'
import { quilometros } from '../formato'
import { type Modelo, nomeDoVeiculo, veiculoDoFrete } from '../frota/veiculos'
import { CURVA, DUR_ROTA } from '../movimento'
import type { Lugar } from '../frota/cenario'
import { nomeDaPonta } from '../ponta'
import { Valor } from './Dinheiro'
import { DesenhoDoLugar, Veiculo } from './Frota'

/** Onde cada frete estava da última vez que a tela o mostrou: ao mudar de etapa, o caminhão anda de lá até o lugar novo. */
const ultimoLugar = new Map<string, number>()

const CLASSE_DO_VEICULO: Record<Cena['veiculo'], string> = {
  ausente: '', fechado: '', vazio: 'desenho--vazio', carregando: 'desenho--aberto', descarregado: 'desenho--aberto desenho--vazio',
}

/**
 * A assinatura do Fretaí: a rota, o caminhão e o dinheiro do frete numa cena só. Substitui a rota grande, os marcos e
 * o medidor de garantia. veiculo: na vitrine ninguém vai levar ainda, então só aparece caminhão se quem chama disser
 * qual (o do motorista que serve no frete). soRota: para quem não participa do frete, sem dizer como ele anda. Uma
 * animação por mudança de etapa, nunca em loop.
 */
export function Estrada({ frete, eventos, pagamento, visao, veiculo, porBairro = false, embutida = false, soRota = false }: {
  frete: FreteNaEstrada; eventos: EventoFrete[]; pagamento: Pagamento | null; visao: Visao; veiculo?: Modelo | null; porBairro?: boolean; embutida?: boolean; soRota?: boolean
}) {
  const reduzido = useReducedMotion()
  const [agora] = useState(() => Date.now())
  const etapa = soRota ? 'aberto' : etapaDe(frete.status, pagamento)
  const cena = cenaDoFrete(etapa)
  const [partida] = useState(() => ultimoLugar.get(frete.id) ?? cena.posicao)
  useEffect(() => { ultimoLugar.set(frete.id, cena.posicao) }, [frete.id, cena.posicao])

  const modelo = etapa === 'aberto' ? veiculo : veiculoDoFrete(frete)
  const lugar = frete.empresa ? 'doca' : 'casa'
  const datas = marcosDaEstrada(frete, eventos)
  const partes = soRota ? [] : dinheiroDaEstrada(frete, pagamento, visao, agora)
  return (
    <section className={embutida ? 'estrada estrada--embutida' : 'estrada'} aria-label="Rota e pagamento">
      <motion.div className="estrada__corpo" style={{ '--andado': partida } as CSSProperties} initial={false}
        animate={{ '--andado': cena.posicao }} transition={{ duration: reduzido ? 0 : DUR_ROTA, ease: CURVA }}>
        <div className="estrada__pontas">
          <Ponta endereco={frete.coleta} porBairro={porBairro} quando={datas.coleta} classe="coleta" nome="De" />
          <Distancia km={frete.distanciaKm} estimada={frete.distanciaEstimada} />
          <Ponta endereco={frete.entrega} porBairro={porBairro} quando={datas.entrega} classe="entrega" nome="para" />
        </div>
        <CenaDaEstrada coleta={lugar} entrega={lugar} modelo={modelo} veiculo={cena.veiculo} />
        {modelo && <span className="visualmente-oculto">Veículo: {nomeDoVeiculo(modelo)}.</span>}
        <div className="estrada__asfalto">
          <div className="estrada__faixa" aria-hidden="true" />
          {partes.length > 0 && <dl className="estrada__dinheiro">{partes.map((p) => <ParteDoDinheiro key={p.nome} parte={p} />)}</dl>}
        </div>
      </motion.div>
    </section>
  )
}

/**
 * A estrada de um frete que ainda não existe, para o resumo de quem publica: antes dos CEPs, só os nomes das pontas.
 * O que se sabe do dinheiro (piso e valor) vem de fora e fica no asfalto, como no frete publicado.
 */
export function EstradaDoResumo({ rota, modelo, children }: {
  rota: { coleta: PontaDoResumo; entrega: PontaDoResumo; distanciaKm: number | null; distanciaEstimada: boolean | null } | null
  modelo: Modelo | null
  children: ReactNode
}) {
  return (
    <section className="estrada" aria-label="Resumo do frete" style={{ '--andado': 0 } as CSSProperties}>
      <div className="estrada__pontas">
        <CidadeDoResumo ponta={rota?.coleta} classe="coleta" nome="Coleta" />
        <Distancia km={rota?.distanciaKm ?? null} estimada={rota?.distanciaEstimada ?? null} />
        <CidadeDoResumo ponta={rota?.entrega} classe="entrega" nome="Entrega" />
      </div>
      <CenaDaEstrada coleta="doca" entrega="doca" modelo={modelo} veiculo="vazio" />
      {modelo && <span className="visualmente-oculto">Caminhão: {nomeDoVeiculo(modelo)}.</span>}
      <div className="estrada__asfalto">
        <div className="estrada__faixa" aria-hidden="true" />
        {children}
      </div>
    </section>
  )
}

type PontaDoResumo = { cidade: string; uf: string }

function CidadeDoResumo({ ponta, classe, nome }: { ponta: PontaDoResumo | undefined; classe: string; nome: string }) {
  return (
    <div className={`estrada__ponta estrada__ponta--${classe}`}>
      {ponta
        ? <span className="estrada__cidade"><span className="visualmente-oculto">{nome}: </span>{ponta.cidade} <span className="estrada__uf">{ponta.uf}</span></span>
        : <span className="estrada__cidade estrada__cidade--falta">{nome}</span>}
    </div>
  )
}

function CenaDaEstrada({ coleta, entrega, modelo, veiculo }: { coleta?: Lugar; entrega?: Lugar; modelo?: Modelo | null; veiculo: Cena['veiculo'] }) {
  return (
    <div className="estrada__cena" aria-hidden="true">
      {coleta && <span className="estrada__lugar--coleta"><DesenhoDoLugar lugar={coleta} /></span>}
      {entrega && <span className="estrada__lugar--entrega"><DesenhoDoLugar lugar={entrega} /></span>}
      {modelo && veiculo !== 'ausente' && <Veiculo modelo={modelo} className={CLASSE_DO_VEICULO[veiculo]} />}
    </div>
  )
}

/** Um pedaço da mesma estrada, parado, para a tela vazia: mostra o que falta (a doca sem caminhão, o caminhão sem carga). */
export function CenaVazia({ coleta, entrega, modelo, posicao = 0 }: { coleta?: Lugar; entrega?: Lugar; modelo?: Modelo; posicao?: Cena['posicao'] }) {
  return (
    <div className="cena-vazia" style={{ '--andado': posicao } as CSSProperties} aria-hidden="true">
      <CenaDaEstrada coleta={coleta} entrega={entrega} modelo={modelo} veiculo="vazio" />
      <div className="cena-vazia__asfalto"><div className="estrada__faixa" /></div>
    </div>
  )
}

/** O km no meio. Sem distância calculada fica o vão, para as duas cidades não mudarem de lugar. */
const Distancia = ({ km, estimada }: { km: number | null; estimada: boolean | null }) =>
  <span className="estrada__km">{km != null && `${estimada ? '≈ ' : ''}${quilometros(km)}`}</span>

function Ponta({ endereco, porBairro, quando, classe, nome }: { endereco: Endereco; porBairro: boolean; quando: string | null; classe: string; nome: string }) {
  const bairro = porBairro && endereco.bairro
  return (
    <div className={`estrada__ponta estrada__ponta--${classe}`}>
      <span className="estrada__cidade">
        <span className="visualmente-oculto">{nome} </span>
        {bairro ? nomeDaPonta(endereco, 'bairro') : endereco.cidade} <span className="estrada__uf">{bairro ? endereco.cidade : endereco.uf}</span>
      </span>
      {quando && <span className="estrada__quando">{quando}</span>}
    </div>
  )
}

function ParteDoDinheiro({ parte: p }: { parte: Parte }) {
  // Com centavos se alguma parte tiver: as parcelas têm de somar o total que a pessoa viu.
  return (
    <div className="estrada__parte">
      <dt>{p.nome}</dt>
      <dd>
        <Valor valor={p.valor} centavos={!Number.isInteger(p.valor)} />
        <span className={`estrada__situacao estrada__situacao--${p.tom}`}><svg viewBox="0 0 16 16" aria-hidden="true"><path d={ICONES[p.icone]} /></svg>{p.texto}</span>
      </dd>
    </div>
  )
}

const ICONES: Record<Parte['icone'], string> = {
  cadeado: 'M4 7V5a4 4 0 0 1 8 0v2h1v8H3V7zm2 0h4V5a2 2 0 0 0-4 0z',
  certo: 'M6.2 13 1.5 8.3l1.9-1.9 2.8 2.8 6.4-6.4 1.9 1.9z',
  espera: 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1m1 7.6 2.6 1.6-1 1.6L7 9.6V4h2z',
  parado: 'M3 2h4v12H3zm6 0h4v12H9z',
}

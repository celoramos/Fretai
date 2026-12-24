import { type CSSProperties, useMemo } from 'react'
import type { TipoCarga } from '../api/tipos'
import { ALTURA_DO_LUGAR, desenhoDaCarga, desenhoDoGuia, desenhoDoLugar, type Guia, type Lugar, PESSOA } from '../frota/cenario'
import type { Forma } from '../frota/traco'
import { CHAO } from '../frota/traco'
import { desenhoDoVeiculo, type Modelo, nomeDoVeiculo } from '../frota/veiculos'

/** O comprimento em decímetros vai para o CSS, que multiplica pela escala da cena (--escala): todos do mesmo tamanho real. */
const comprimento = (dm: number) => ({ '--comprimento': dm }) as CSSProperties

/** Perfil de um veículo da frota. Com nome, é imagem para o leitor de tela; sem, é enfeite ao lado de um texto. */
export function Veiculo({ modelo, nomeado = false, mini = false, className = '' }: { modelo: Modelo; nomeado?: boolean; mini?: boolean; className?: string }) {
  const { tipo, carroceria } = modelo
  const { largura, formas } = useMemo(() => desenhoDoVeiculo({ tipo, carroceria }), [tipo, carroceria])
  return (
    <svg className={`desenho desenho--veiculo ${mini ? 'desenho--mini' : ''} ${className}`} viewBox={`-2 0 ${largura + 4} ${CHAO + 0.6}`} style={comprimento(largura + 4)}
      {...(nomeado ? { role: 'img', 'aria-label': nomeDoVeiculo(modelo) } : { 'aria-hidden': true })}>
      <Formas formas={formas} />
    </svg>
  )
}

export function DesenhoDoLugar({ lugar }: { lugar: Lugar }) {
  const { largura, formas } = desenhoDoLugar(lugar)
  return <svg className="desenho" viewBox={`-2 0 ${largura + 4} ${ALTURA_DO_LUGAR}`} style={comprimento(largura + 4)} aria-hidden="true"><Formas formas={formas} /></svg>
}

/** Uma pessoa de 1,75 m, para dar a escala do veículo. */
export const Pessoa = () => (
  <svg className="desenho" viewBox={`0 0 ${PESSOA.largura} ${CHAO + 0.6}`} style={comprimento(PESSOA.largura)} aria-hidden="true"><Formas formas={PESSOA.formas} /></svg>
)

export const DesenhoDaCarga = ({ carga }: { carga: TipoCarga }) => (
  <svg className="desenho desenho--carga" viewBox="0 0 64 48" aria-hidden="true"><Formas formas={desenhoDaCarga(carga)} /></svg>
)

/** O que tem de caber na foto, antes de a câmera abrir. */
export const GuiaDeFoto = ({ guia }: { guia: Guia }) => (
  <svg className="desenho desenho--guia" viewBox="0 0 120 90" aria-hidden="true"><Formas formas={desenhoDoGuia(guia)} /></svg>
)

function Formas({ formas }: { formas: Forma[] }) {
  return formas.map((f, i) => {
    // A ordem é a de pintura e nunca muda: o índice é a identidade da figura.
    if (f.f === 'path') return <path key={i} className={f.c} d={f.d} />
    if (f.f === 'rect') return <rect key={i} className={f.c} x={f.x} y={f.y} width={f.w} height={f.h} rx={f.q || undefined} />
    if (f.f === 'circle') return <circle key={i} className={f.c} cx={f.x} cy={f.y} r={f.r} strokeWidth={f.traco} strokeDasharray={f.tracejado} />
    return <g key={i} className={f.c}><Formas formas={f.dentro} /></g>
  })
}

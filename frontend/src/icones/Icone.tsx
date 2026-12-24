import { TRACOS, type NomeIcone } from './tracos'

/**
 * Um ícone do conjunto. É sempre decoração (aria-hidden): quem dá o nome é o texto ao lado ou o aria-label do botão.
 * O traço tem a mesma espessura em qualquer tamanho; ver .icone em componentes.css.
 */
export function Icone({ nome, tamanho = 24, className }: { nome: NomeIcone; tamanho?: number; className?: string }) {
  return (
    <svg className={className ? `icone ${className}` : 'icone'} viewBox="0 0 24 24" width={tamanho} height={tamanho} aria-hidden="true">
      {TRACOS[nome].map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

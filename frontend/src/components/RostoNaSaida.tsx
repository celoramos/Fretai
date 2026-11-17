import { Etiqueta } from './ui'

/** A caixa da publicação (empresa) e do pedido (cliente). Desmarcada por padrão: selfie em todo frete atrapalha. */
export function CaixaRostoNaSaida({ marcada, aoMudar }: { marcada: boolean; aoMudar: (marcada: boolean) => void }) {
  return (
    <label className="opcao">
      <input type="checkbox" name="exigirRostoNaSaida" checked={marcada} onChange={(e) => aoMudar(e.target.checked)} />
      <span className="opcao__texto">
        <strong>Exigir conferência do rosto do motorista na saída</strong>
        <span>Na coleta, o motorista tira uma selfie antes de sair. Se não bater, você confere a CNH e libera.</span>
      </span>
    </label>
  )
}

/** O motorista vê antes de propor, para ninguém descobrir no pátio que precisa de selfie. */
export function SeloRostoNaSaida() {
  return <Etiqueta tom="info">Pede rosto na saída</Etiqueta>
}

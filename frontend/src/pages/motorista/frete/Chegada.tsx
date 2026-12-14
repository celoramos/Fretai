import { useState } from 'react'
import { api, comoProblema } from '../../../api/cliente'
import type { Frete } from '../../../api/tipos'
import { BaseDaConta, ParadaDaEstadia } from '../../../components/ResumoEstadia'
import { Aviso } from '../../../components/ui'
import { posicaoAtual } from '../../../geo'

/**
 * O cronômetro da estadia: ao chegar ao endereço, o motorista marca pelo GPS. Passadas as horas livres, a espera
 * vira estadia, e o contratante vê a mesma conta.
 */
export function Chegada({ frete, onde, aoMudar }: { frete: Frete; onde: 'coleta' | 'entrega'; aoMudar: () => void }) {
  const [marcando, setMarcando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const estadia = frete.estadia

  async function marcar() {
    setMarcando(true)
    setErro(null)
    try {
      const aqui = await posicaoAtual()
      await api('POST', `/api/fretes/${frete.id}/chegada`, { latitude: aqui.lat, longitude: aqui.lng })
      aoMudar()
    } catch (falha) {
      setErro(comoProblema(falha).detail)
      setMarcando(false)
    }
  }

  if (estadia?.[onde]) {
    return (
      <div className="estadia-resumo">
        <ParadaDaEstadia estadia={estadia} onde={onde} />
        <BaseDaConta estadia={estadia} />
      </div>
    )
  }
  return (
    <div className="estadia-resumo">
      {erro && <Aviso tom="perigo" titulo="Não deu para marcar a chegada.">{erro}</Aviso>}
      <button type="button" className="botao botao--secundario botao--largo" onClick={marcar} disabled={marcando}>
        {marcando ? 'Pegando a localização…' : `Cheguei ${onde === 'coleta' ? 'na coleta' : 'na entrega'}`}
      </button>
      <p className="frete-c__texto--menor">Marque ao chegar, mesmo que fique na fila: depois de 5 h parado, a espera vira estadia paga (Lei 11.442/2007).</p>
    </div>
  )
}

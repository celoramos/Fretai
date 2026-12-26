import type { Frete, PerfilMotorista } from '../../../api/tipos'
import { Avatar } from '../../../components/Avatar'
import { CATEGORIAS } from '../../../formato'
import { reputacaoDe } from '../../../propostas'

/** Quem vai levar: o nome do motorista e o veículo, com a placa em letra de máquina. */
export function Motorista({ nome, perfil, veiculo, documentos = false }: { nome: string; perfil?: PerfilMotorista; veiculo: Frete['veiculo']; documentos?: boolean }) {
  return (
    <div className="quem">
      <Avatar nome={nome} grande />
      <span className="quem__texto">
        <strong>{nome}</strong>
        {perfil && <span>{reputacaoDe(perfil, documentos)}</span>}
        {veiculo && <span>{CATEGORIAS[veiculo.categoria].nome.split(' ')[0]}{veiculo.modelo && ` ${veiculo.modelo}`} <span className="placa-mono">{veiculo.placa}</span></span>}
      </span>
    </div>
  )
}


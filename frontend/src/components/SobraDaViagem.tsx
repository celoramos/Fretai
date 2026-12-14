import { useState } from 'react'
import { Link } from 'react-router-dom'
import { contaDaOferta, lerCustos } from '../custosDoMotorista'
import { reais } from '../formato'

const brl = (v: number) => `R$\u00a0${reais(Math.round(Math.abs(v)))}`

/**
 * Quanto sobra da oferta depois do diesel, indo e voltando vazio, com o consumo e o preço do diesel que o motorista
 * guardou na calculadora. No card, uma linha; na página do frete, a conta e o convite para guardar os custos.
 */
export function SobraDaViagem({ valor, distanciaKm, compacto = false }: { valor: number | null; distanciaKm: number | null; compacto?: boolean }) {
  const [custos] = useState(lerCustos)
  const conta = contaDaOferta(custos, valor, distanciaKm)
  if (!conta || conta.sobra == null) {
    if (compacto || valor == null || distanciaKm == null) return null
    return (
      <p className="frete-c__texto--menor">
        <Link to="/motorista/calculadora">Guarde o consumo do caminhão e o preço do diesel</Link> uma vez, e cada frete mostra quanto sobra.
      </p>
    )
  }
  const prejuizo = conta.sobra < 0
  const classe = prejuizo ? 'sobra sobra--prejuizo' : 'sobra'
  if (compacto) {
    return <span className={classe}>{prejuizo ? 'Prejuízo' : 'Sobra'} ≈ {brl(conta.sobra)} voltando vazio</span>
  }
  return (
    <p className={classe}>
      Diesel ida e volta vazio: {brl(conta.diesel)}. {prejuizo ? 'Prejuízo' : 'Sobra'} de {brl(conta.sobra)}, antes do pedágio.
    </p>
  )
}

import { type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import type { Frete, FreteEncontrado, PerfilEmpresa, Veiculo } from '../api/tipos'
import { fatiaDaEstrada, faltaParaOPiso, reaisPorKm, rotaCurta, valorDoFrete } from '../busca'
import { exigenciaDoFrete, tituloDoFrete } from '../compatibilidade'
import { contratante, diaDaSemana, faixaDoPeso, quilometros, reais } from '../formato'
import { modeloDe, veiculoDoFrete } from '../frota/veiculos'
import { item, transicao } from '../movimento'
import { Valor } from './Dinheiro'
import { Veiculo as Desenho } from './Frota'
import { SobraDaViagem } from './SobraDaViagem'

/**
 * O frete na lista do motorista: quanto paga e quanto dá por km, a rota, a estrada no tamanho da viagem (maiorKm é
 * o mais longo da lista) e o que decide se vale. meuVeiculo: o dele, quando leva: aparece no frete de empresa; o de
 * pessoa física pede um tamanho mínimo, e o desenho é esse tamanho. naoLeva: o motivo de nenhum veículo dele levar; a linha aparece apagada, sem link. referencia: de onde a
 * distância é medida quando não é de onde o motorista está (ex.: o destino de um frete, nas sugestões de volta).
 */
export function CardFrete({ achado, maiorKm, perfil, referencia, naoLeva, meuVeiculo }: {
  achado: FreteEncontrado; maiorKm: number; perfil?: PerfilEmpresa; referencia?: string; naoLeva?: string | null; meuVeiculo?: Veiculo | null
}) {
  const { frete, distanciaOrigemKm } = achado
  const dia = diaDaSemana(frete.dataColeta)
  const quando = `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${perto(distanciaOrigemKm, referencia)}`
  const conteudo = (
    <>
      <QuantoPaga frete={frete} />
      <span className="frete-l__rota">{rotaCurta(frete)}</span>
      <EstradaCurta frete={frete} maiorKm={maiorKm} meuVeiculo={meuVeiculo} />
      <span className="frete-l__detalhes">
        <span><span className="frete-l__quando">{quando}</span>. {tituloDoFrete(frete)}</span>
        {naoLeva ? <span className="frete-l__alerta">{exigenciaDoFrete(frete)}: {naoLeva}</span> : <OQueDecide frete={frete} perfil={perfil} />}
      </span>
    </>
  )
  if (naoLeva) {
    return <motion.article layout="position" transition={transicao} className="frete-l frete-l--apagado" variants={item} aria-label={`${tituloDoFrete(frete)}. Seu veículo não leva este frete.`}>{conteudo}</motion.article>
  }
  return (
    <motion.article layout="position" transition={transicao} className="frete-l" variants={item}>
      <Link to={`/motorista/fretes/${frete.id}`} className="frete-l__link">{conteudo}</Link>
    </motion.article>
  )
}

function QuantoPaga({ frete }: { frete: Frete }) {
  const valor = valorDoFrete(frete)
  const porKm = reaisPorKm(frete)
  return (
    <span className="frete-l__dinheiro">
      {valor == null ? <span className="card-frete__combinar">A combinar</span> : <Valor valor={valor} tamanho="grande" />}
      {porKm != null && <span className="frete-l__porkm"><Valor valor={porKm} centavos /><span className="valor__moeda">/km</span></span>}
    </span>
  )
}

/** Todas na mesma escala: o dobro do comprimento é o dobro da viagem. */
function EstradaCurta({ frete, maiorKm, meuVeiculo }: { frete: Frete; maiorKm: number; meuVeiculo?: Veiculo | null }) {
  const km = frete.distanciaKm
  const medida = [km != null && `${frete.distanciaEstimada ? '≈ ' : ''}${quilometros(km)}`, frete.pesoKg && faixaDoPeso(frete.pesoKg).toLowerCase()].filter(Boolean).join(', ')
  return (
    <span className="frete-l__viagem">
      <span className="frete-l__estrada" style={{ '--fatia': fatiaDaEstrada(km, maiorKm) } as CSSProperties}>
        <Desenho modelo={meuVeiculo && !frete.cliente ? modeloDe(meuVeiculo) : veiculoDoFrete(frete)} mini nomeado />
      </span>
      <span>{medida}</span>
    </span>
  )
}

/** Quem publicou e se paga em dia; o que falta para o piso; valor fora da curva; o que sobra depois do diesel. */
function OQueDecide({ frete, perfil }: { frete: Frete; perfil?: PerfilEmpresa }) {
  const valor = valorDoFrete(frete)
  const falta = faltaParaOPiso(frete.preco, valor)
  return (
    <>
      {!frete.cliente && <span>{contratante(frete).nome}{perfil && <>, <EmDia perfil={perfil} /></>}</span>}
      {falta != null && <span className="frete-l__alerta">R$&nbsp;{reais(falta)} abaixo do piso ANTT{frete.preco?.coeficientesDeExemplo && <span className="frete-l__exemplo"> (piso de exemplo)</span>}</span>}
      {frete.preco?.acimaDaMedia && <span className="frete-l__alerta">Muito acima da média desta rota. Confira {contratante(frete).quem}.</span>}
      {frete.exigirRostoNaSaida && <span>Pede o rosto na saída</span>}
      <SobraDaViagem valor={valor} distanciaKm={frete.distanciaKm} compacto />
    </>
  )
}

function EmDia({ perfil }: { perfil: PerfilEmpresa }) {
  const emDia = perfil.percentualSaldosPagosEmDia
  if (emDia == null) return <>sem histórico de pagamento</>
  return <span className={emDia < 85 ? 'frete-l__alerta' : undefined}>{Math.round(emDia)}% dos saldos em dia</span>
}

/** Menos de 1 km vira "em Santos" ou "a menos de 1 km de você": "a 0 km" não diz nada. */
function perto(km: number, referencia?: string) {
  if (km < 1) return referencia ? `em ${referencia}` : 'a menos de 1 km de você'
  return `a ${quilometros(km)} de ${referencia ?? 'você'}`
}

export function Reputacao({ nome, perfil }: { nome: string; perfil?: PerfilEmpresa }) {
  const emDia = perfil?.percentualSaldosPagosEmDia
  return (
    <p className="reputacao">
      <span className="reputacao__nome">{nome}</span>
      {perfil && (
        <>
          <span>{perfil.mediaNotas != null ? `★ ${perfil.mediaNotas.toFixed(1).replace('.', ',')}` : 'Sem avaliações'}</span>
          <span className={emDia != null && emDia < 85 ? 'reputacao__emdia reputacao__emdia--baixo' : 'reputacao__emdia'}>
            {emDia != null ? `${Math.round(emDia)}% dos saldos pagos em dia` : 'Sem histórico de pagamento'}
          </span>
        </>
      )}
    </p>
  )
}

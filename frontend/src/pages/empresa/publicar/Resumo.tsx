import { Valor } from '../../../components/Dinheiro'
import { EstradaDoResumo } from '../../../components/Estrada'
import { LinhaDaTaxa } from '../../../components/LinhaDaTaxa'
import { lerReais, reais } from '../../../formato'
import { veiculoDoFrete } from '../../../frota/veiculos'
import { partesDoValor } from '../../../negociacao'
import { comAdicional, diferencaDoPiso, eixosDoPiso, menorCaminhao, type Previa } from '../../../previa'
import type { Rascunho } from './rascunho'
import type { EstadoDaPrevia } from './usePrevia'

/**
 * O frete que vai ser publicado, na mesma estrada em que ele aparece depois: cidades, distância, o caminhão marcado e,
 * no asfalto, o piso da ANTT ao lado do valor da empresa. Nada aqui impede de publicar: quem decide é a API.
 */
export function Resumo({ r, estado, adicionalPercentual, taxa }: {
  r: Rascunho; estado: EstadoDaPrevia; adicionalPercentual: number | null | undefined; taxa: number | null
}) {
  const previa = estado.fase === 'pronta' ? estado.previa : null
  const rota = estado.fase === 'calculando' ? estado.rota : previa
  const recado = recadoDe(estado)
  return (
    <EstradaDoResumo rota={rota} modelo={caminhaoMarcado(r)}>
      <div className="resumo__conta">
        <div aria-live="polite">
          {recado && <p className="resumo__recado">{recado}</p>}
          {previa && <Piso previa={previa} marcados={r.veiculos.length} />}
        </div>
        <SeuValor r={r} previa={previa} adicionalPercentual={adicionalPercentual} taxa={taxa} />
      </div>
    </EstradaDoResumo>
  )
}

/** O caminhão da conta do piso. Sem nenhum marcado, qualquer um serve: desenhar um seria escolher pela empresa. */
function caminhaoMarcado(r: Rascunho) {
  const tipo = menorCaminhao(r.veiculos)
  return tipo ? veiculoDoFrete({ veiculo: null, categoriaVeiculo: null, veiculosAceitos: [tipo], carroceriasAceitas: r.carrocerias }) : null
}

function recadoDe(estado: EstadoDaPrevia) {
  if (estado.fase === 'vazia') return 'Com os dois CEPs, a distância e o piso da ANTT aparecem aqui.'
  if (estado.fase === 'calculando') return estado.rota ? 'Refazendo o piso…' : 'Calculando a distância…'
  // CEP que não existe: a frase da API diz qual. O resto é falha passageira, e não impede de publicar.
  if (estado.fase === 'erro') return estado.problema.status === 422 ? estado.problema.detail : 'Não deu para calcular a distância agora. Você pode publicar assim mesmo.'
  if (estado.previa.distanciaKm == null) return 'O mapa não achou um dos CEPs. O frete pode ser publicado, mas sai sem distância e sem piso.'
  return estado.previa.pisoMinimo == null ? 'A tabela da ANTT não tem piso para esta carga neste caminhão.' : null
}

function Piso({ previa, marcados }: { previa: Previa; marcados: number }) {
  const { pisoMinimo: piso, eixosConsiderados: eixos, coeficientesDeExemplo: exemplo } = previa
  if (piso == null || eixos == null) return null
  return (
    <div className="resumo__parte">
      <p className="resumo__nome">Piso ANTT{exemplo ? ', de exemplo' : ''}</p>
      <Valor valor={piso} />
      <p className="resumo__nota">{eixosDoPiso(eixos, marcados)}</p>
    </div>
  )
}

function SeuValor({ r, previa, adicionalPercentual, taxa }: {
  r: Rascunho; previa: Previa | null; adicionalPercentual: number | null | undefined; taxa: number | null
}) {
  const valor = lerReais(r.valor)
  if (r.aCombinar) return <div className="resumo__parte"><p className="resumo__nome">Seu valor</p><p className="resumo__combinar">A combinar</p></div>
  if (!(valor > 0)) return null
  const soma = comAdicional(valor, adicionalPercentual)
  const total = soma?.total ?? valor
  const { naSaida, naEntrega } = partesDoValor(total, r.adiantamento)
  const diferenca = previa?.pisoMinimo == null ? null : diferencaDoPiso({ valor: total, piso: previa.pisoMinimo, exemplo: previa.coeficientesDeExemplo === true })
  return (
    <div className="resumo__parte">
      <p className="resumo__nome">{soma ? 'Total com feriado' : 'Seu valor'}</p>
      <Valor valor={total} />
      {soma && <p className="resumo__nota">R$&nbsp;{reais(valor)} mais R$&nbsp;{reais(soma.adicional)} de feriado</p>}
      {r.adiantamento > 0 && <p className="resumo__nota">R$&nbsp;{reais(naSaida)} na saída e R$&nbsp;{reais(naEntrega)} na entrega</p>}
      {diferenca && <p className={diferenca.abaixo ? 'resumo__nota resumo__nota--abaixo' : 'resumo__nota'}>{diferenca.texto}</p>}
      <LinhaDaTaxa valor={total} percentual={taxa} className="resumo__nota" />
    </div>
  )
}

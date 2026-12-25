/*
 * O frete fechado, do lado de quem dirige: uma frase com o que está acontecendo e uma ação só, a próxima. A tela
 * (pages/motorista/frete) desenha; aqui fica a regra, que os testes conferem.
 */
import type { Endereco, Frete, Pagamento } from './api/tipos'
import { etapaDe } from './estrada.ts'
import { diaMes, horaMinuto, reais } from './formato.ts'
import { recebimentos } from './recebimentos.ts'
import { pixGarantido } from './situacao.ts'

export type Acao = 'conversar' | 'chegar' | 'sair' | 'registrar' | 'volta'
export interface Passo {
  frase: string
  acao: Acao | null
  /** Uma linha embaixo do botão: por que tocar ou o que vem depois. */
  ajuda: string | null
}

interface Situacao {
  frete: Pick<Frete, 'status' | 'estadia' | 'exigirRostoNaSaida' | 'entrega'>
  pagamento: Pagamento | null
  /** O GPS não deixou marcar a chegada e o motorista escolheu seguir: vale como chegada nesta tela. */
  pulou: boolean
  quem: string
}

const brl = (v: number) => `R$ ${reais(v)}`

export function passoDoMotorista(s: Situacao, agora: number): Passo {
  const etapa = etapaDe(s.frete.status, s.pagamento)
  if (etapa === 'sem-pix') {
    return { frase: `Não saia ainda. ${s.quem} precisa pagar o Pix.`, acao: 'conversar', ajuda: 'Avisamos no seu WhatsApp quando o Pix cair.' }
  }
  if (etapa === 'guardado') return naColeta(s)
  if (etapa === 'na-estrada') return naEstrada(s)
  if (etapa === 'contestado') {
    return { frase: `A entrega foi contestada. Os ${brl(s.pagamento?.valorSaldo ?? 0)} ficam parados até a decisão.`, acao: null, ajuda: null }
  }
  return { frase: etapa === 'pago' ? frasePago(s.pagamento) : fraseEntregue(s.pagamento, agora), acao: 'volta', ajuda: `Saindo de perto de ${s.frete.entrega.cidade}, no seu veículo.` }
}

function naColeta({ frete, pagamento, pulou, quem }: Situacao): Passo {
  if (!frete.estadia?.coleta && !pulou) {
    return { frase: 'O dinheiro já está guardado. Pode ir carregar.', acao: 'chegar', ajuda: 'Marque ao chegar, mesmo se tiver fila: é o que conta a estadia.' }
  }
  const adiantamento = pagamento?.valorAdiantamento ?? 0
  return {
    frase: 'Tudo certo para carregar. O dinheiro está guardado.', acao: 'sair',
    ajuda: frete.exigirRostoNaSaida ? `${quem} pediu uma selfie sua antes de sair.`
      : adiantamento > 0 ? `Ao iniciar, os ${brl(adiantamento)} da saída vão para a sua chave Pix.` : 'Toque quando a carga estiver pronta para sair.',
  }
}

function naEstrada({ frete, pagamento, pulou }: Situacao): Passo {
  if (!frete.estadia?.entrega && !pulou) return { frase: fraseDaViagem(pagamento), acao: 'chegar', ajuda: 'Depois vêm a foto, a assinatura e o GPS.' }
  return { frase: 'Descarregou? Registre a entrega.', acao: 'registrar', ajuda: 'Foto, assinatura e GPS a até 500 m do destino: é isso que libera o pagamento.' }
}

function fraseDaViagem(p: Pagamento | null) {
  if (!p || !pixGarantido(p)) return 'Boa viagem.'
  if (p.valorAdiantamento <= 0) return 'Boa viagem. O dinheiro está guardado e sai depois da entrega.'
  return `Boa viagem. Os ${brl(p.valorAdiantamento)} da saída ${p.status === 'RETIDO' ? 'estão a caminho da' : 'já caíram na'} sua conta.`
}

function fraseEntregue(p: Pagamento | null, agora: number) {
  if (p?.status === 'PENDENTE') return 'Entrega registrada, mas o Pix deste frete ainda não foi pago.'
  if (p && p.valorDevolucao > 0) return fraseDecidida(p, agora)
  if (!p || p.valorSaldo <= 0) return 'Entrega registrada.'
  const saldo = brl(p.valorSaldo)
  if (!p.saldoLiberavelApos) return `Entregue. Os ${saldo} saem depois do prazo de contestação.`
  if (new Date(p.saldoLiberavelApos).getTime() <= agora) return `Entregue. O prazo de contestação acabou: os ${saldo} estão a caminho da sua conta.`
  return `Entregue. Os ${saldo} saem depois de ${diaMes(p.saldoLiberavelApos)}, às ${horaMinuto(p.saldoLiberavelApos)}, se ninguém contestar.`
}

/** Parte do saldo voltou para quem pagou: a contestação já foi decidida e ninguém contesta de novo. */
function fraseDecidida(p: Pagamento, agora: number) {
  if (p.valorSaldo <= 0) return 'A contestação foi decidida, e o saldo voltou para quem pagou.'
  const quando = p.saldoLiberavelApos && new Date(p.saldoLiberavelApos).getTime() > agora
    ? `saem depois de ${diaMes(p.saldoLiberavelApos)}, às ${horaMinuto(p.saldoLiberavelApos)}` : 'estão a caminho da sua conta'
  return `A contestação foi decidida. Os ${brl(p.valorSaldo)} que ficaram com você ${quando}.`
}

/** Só o que saiu para ele: a parte que uma contestação devolveu não entra na soma. */
function frasePago(p: Pagamento | null) {
  const total = p ? recebimentos(p).reduce((t, r) => t + r.valor, 0) : 0
  if (total > 0) return `Frete pago. Os ${brl(total)} já estão na sua conta.`
  return p && p.valorDevolucao > 0 ? 'Frete encerrado.' : 'Frete pago.'
}

/** Rota até lá no mapa do celular. O endereço escrito vem antes da coordenada, que às vezes é só o centro do CEP. */
export function linkMapa(e: Pick<Endereco, 'enderecoCompleto' | 'cidade' | 'uf' | 'latitude' | 'longitude'>) {
  const destino = e.enderecoCompleto ?? (e.latitude != null && e.longitude != null ? `${e.latitude},${e.longitude}` : `${e.cidade}/${e.uf}`)
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`
}

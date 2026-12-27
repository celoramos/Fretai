/** Um frete pelo id: detalhe, edição e tudo o que acontece com ele (propostas, aceite, viagem, canhoto, Pix). */
import type { Avaliacao, Canhoto, Documento, Endereco, Frete } from '../../tipos'
import { documentos, podeVer, rostoConferido, saidaDe, semRecusa, semUrl, semValidade } from '../cadastros'
import { avaliacoes, canhotos, consultasPix, fotosCarga, paraQuem, publico, telefones } from '../entrega'
import { fecharConta } from '../estadia'
import { estadiaDevida } from '../../../cobrancaDaEstadia'
import { errosDaPublicacao, montarFrete } from '../regras'
import { invalido, json, pagina, problema, rostoNecessario } from '../resposta'
import type { Autenticado, Rota } from '../roteador'
import { encerrarPropostas } from './negociacao'
import { cobrancaDaEstadia, cobrancasEstadia, distanciaReta, E1, M1, U_CLIENTE, ev, eventos, fretes, iso, pagamento, pagamentos, perfisMotorista, proposta, propostas, registrar, resumoVeiculo, veiculos } from '../semente'

function naoLeva(f: Frete, veiculoId: unknown) {
  const v = veiculos.find((x) => x.id === veiculoId) ?? veiculos.find((x) => x.motoristaId === M1)
  if (!v) return problema(422, 'Não deu para continuar', 'Cadastre um veículo no Perfil antes de negociar.')
  const ordem = ['UTILITARIO', 'VAN', 'CAMINHAO']
  if (f.categoriaVeiculo && ordem.indexOf(v.categoria) < ordem.indexOf(f.categoriaVeiculo)) {
    const exigencia = { UTILITARIO: 'qualquer veículo', VAN: 'van, furgão ou caminhão', CAMINHAO: 'caminhão' }[f.categoriaVeiculo]
    return problema(422, 'Não deu para continuar', `Este frete precisa de ${exigencia}.`)
  }
  const teto = { UTILITARIO: 700, VAN: 1500, CAMINHAO: null }[v.categoria]
  if (f.cliente && teto != null && f.pesoKg != null && f.pesoKg > teto) {
    const comArtigo = { UTILITARIO: 'Um utilitário', VAN: 'Uma van ou furgão', CAMINHAO: 'Um caminhão' }[v.categoria]
    const kg = (n: number) => new Intl.NumberFormat('pt-BR').format(n)
    return problema(422, 'Não deu para continuar', `${comArtigo} leva até ${kg(teto)} kg, e esta carga tem ${kg(f.pesoKg)} kg.`)
  }
  return null
}

function novaAvaliacao(f: Frete, lado: Avaliacao['lado'], nota: number, comentario: unknown): Avaliacao {
  return {
    id: `av${avaliacoes.length + 1}`, freteId: f.id, lado, avaliadoTipo: lado === 'MOTORISTA' ? (f.empresa ? 'EMPRESA' : 'CLIENTE') : 'MOTORISTA',
    avaliadoId: lado === 'MOTORISTA' ? (f.empresa?.id ?? f.cliente?.id ?? '') : (f.motorista?.id ?? ''), nota,
    comentario: (comentario as string | null) ?? null, criadaEm: iso(0),
  }
}

function quemParticipa(f: Frete, token: string) {
  const ehMotorista = token === 'demo-motorista' && f.motorista?.id === M1
  const ehContratante = (token === 'demo-cliente' && f.cliente?.id === U_CLIENTE) || (token === 'demo-empresa' && f.empresa?.id === E1)
  return { ehMotorista, ehContratante }
}

/** Quem contratou vê o motorista; o motorista vê a empresa ou o cliente. */
function contatoDoOutroLado(f: Frete, ehContratante: boolean) {
  if (ehContratante) return f.motorista ? { nome: f.motorista.nome, telefone: telefones[f.motorista.id] ?? '19998765432' } : null
  if (f.empresa) return { nome: f.empresa.nomeFantasia ?? f.empresa.razaoSocial, telefone: '1932104400' }
  return f.cliente ? { nome: f.cliente.nome, telefone: telefones[f.cliente.id] } : null
}

type RotaDoFrete = {
  metodo?: string
  /** O trecho depois do id, como '/canhoto'; '' para o próprio frete. */
  sub: string
  responder: (f: Frete, c: Autenticado) => Response | null
}

/** Na ordem: a primeira que casar vence. Sem método, vale qualquer um que as anteriores não pegaram. */
const rotasDoFrete: RotaDoFrete[] = [
  { metodo: 'GET', sub: '', responder: (f, { token }) => json(paraQuem(f, token)) },
  {
    metodo: 'PUT', sub: '',
    responder: (f, { b }) => {
      if (f.status !== 'PUBLICADO') return problema(409, 'Não dá para fazer isso agora', 'O frete só pode ser editado antes de receber propostas.')
      const erros = errosDaPublicacao(b)
      if (Object.keys(erros).length) return invalido(erros)
      Object.assign(f, montarFrete(b, f))
      return json(f)
    },
  },
  { metodo: 'GET', sub: '/eventos', responder: (f) => json(eventos[f.id] ?? []) },
  {
    metodo: 'GET', sub: '/retorno',
    responder: (f) => {
      const km = (a: Endereco, z: Endereco) => Math.round(distanciaReta(a, z) * 1.2)
      const achados = fretes
        .filter((x) => x.id !== f.id && (x.status === 'PUBLICADO' || x.status === 'PROPOSTA_ENVIADA'))
        .map((x) => ({ distanciaOrigemKm: km(f.entrega, x.coleta), frete: publico(x) }))
        .filter((a) => a.distanciaOrigemKm <= 150)
        .sort((a, z) => a.distanciaOrigemKm - z.distanciaOrigemKm)
      return json(pagina(achados))
    },
  },
  { metodo: 'GET', sub: '/avaliacoes', responder: (f) => json(avaliacoes.filter((a) => a.freteId === f.id)) },
  {
    sub: '/avaliacoes',
    responder: (f, { b, token }) => {
      if (f.status !== 'ENTREGUE' && f.status !== 'PAGO') return problema(422, 'Ainda não', 'Só é possível avaliar depois da entrega.')
      const lado = token === 'demo-motorista' ? 'MOTORISTA' : 'CONTRATANTE'
      if (avaliacoes.some((a) => a.freteId === f.id && a.lado === lado)) return problema(409, 'Já avaliado', 'Este frete já foi avaliado por você.')
      const nota = Number(b.nota)
      if (!(nota >= 1 && nota <= 5)) return json({ title: 'Confira os campos', detail: 'A nota vai de 1 a 5.', status: 400, erros: { nota: 'A nota vai de 1 a 5.' } }, 400)
      const nova = novaAvaliacao(f, lado, nota, b.comentario)
      avaliacoes.push(nova)
      return json(nova, 201)
    },
  },
  { metodo: 'GET', sub: '/documentos', responder: (f, { token }) => json(documentos.filter((x) => x.freteId === f.id && podeVer(x, token)).map(semUrl)) },
  {
    sub: '/documentos',
    responder: (f, { corpo, token }) => {
      if (token !== 'demo-motorista') return problema(403, 'Você não tem acesso a isso', 'Só motoristas enviam documentos.')
      const dados = corpo as FormData
      const arquivo = dados.get('arquivo')
      if (!(arquivo instanceof Blob)) return problema(400, 'Sem arquivo', 'Envie PDF, PNG ou JPEG.')
      if (arquivo.size > 10 * 1024 * 1024) return problema(422, 'Arquivo grande', 'O arquivo deve ter até 10 MB.')
      const novo = {
        id: `d${documentos.length + 1}`, motoristaId: M1, freteId: f.id, tipo: String(dados.get('tipo')) as Documento['tipo'],
        contentType: arquivo.type, tamanhoBytes: arquivo.size, verificado: false, verificadoEm: null, ...semRecusa, ...semValidade, criadoEm: iso(0), url: URL.createObjectURL(arquivo),
      }
      documentos.push(novo)
      return json(semUrl(novo), 201)
    },
  },
  {
    metodo: 'GET', sub: '/canhoto',
    responder: (f) => {
      return canhotos[f.id] ? json(canhotos[f.id]) : problema(404, 'Sem canhoto', 'Este frete ainda não tem canhoto.')
    },
  },
  {
    metodo: 'POST', sub: '/canhoto',
    responder: (f, { corpo }) => {
      if (f.status !== 'EM_TRANSITO') return problema(409, 'Fora da hora', 'O canhoto é registrado com a carga em trânsito, na chegada ao destino.')
      if (canhotos[f.id]) return problema(409, 'Conflito', 'Este frete já tem canhoto.')
      const dados = corpo as FormData
      const lat = Number(dados.get('latitude'))
      const lng = Number(dados.get('longitude'))
      const destinoKm = f.entrega.latitude != null && f.entrega.longitude != null
        ? Math.hypot((lat - f.entrega.latitude) * 111, (lng - f.entrega.longitude) * 102) : null
      if (destinoKm != null && destinoKm > 0.5) {
        return problema(422, 'Longe do destino', `O GPS está a ${destinoKm.toFixed(1)} km do endereço de entrega. O canhoto só vale a até 500 m.`)
      }
      const foto = dados.get('foto')
      const assinatura = dados.get('assinatura')
      const nome = String(dados.get('nomeRecebedor') ?? '').trim()
      const c: Canhoto = {
        id: `c-${f.id}`, freteId: f.id, nomeRecebedor: nome, latitude: lat, longitude: lng, distanciaDestinoKm: destinoKm,
        localConferido: destinoKm != null, registradoEm: iso(0), contestacaoAte: iso(1), contestado: false, motivoContestacao: null,
        resolucao: null, fotoUrl: foto instanceof Blob ? URL.createObjectURL(foto) : null,
        assinaturaUrl: assinatura instanceof Blob ? URL.createObjectURL(assinatura) : null,
      }
      canhotos[f.id] = c
      ;(eventos[f.id] ??= []).push({ ...ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', 0), observacao: `Canhoto digital: recebido por ${nome}.` })
      entregar(f, c.contestacaoAte)
      return json(c, 201)
    },
  },
  { metodo: 'GET', sub: '/fotos', responder: (f) => json(fotosCarga[f.id] ?? []) },
  {
    sub: '/fotos',
    responder: (f, { corpo, token }) => {
      if (token !== 'demo-cliente' || f.cliente?.id !== U_CLIENTE) return problema(403, 'Você não tem acesso a isso', 'Só quem pediu o frete envia fotos.')
      if (f.status !== 'PUBLICADO' && f.status !== 'PROPOSTA_ENVIADA') return problema(422, 'Não deu para continuar', 'As fotos entram antes de o frete fechar.')
      const lista = (fotosCarga[f.id] ??= [])
      if (lista.length >= 5) return problema(422, 'Não deu para continuar', 'Até 5 fotos por pedido.')
      const foto = (corpo as FormData).get('foto')
      if (!(foto instanceof Blob) || !['image/jpeg', 'image/png'].includes(foto.type)) return problema(422, 'Não deu para continuar', 'A foto da carga deve ser JPEG ou PNG.')
      const nova = { id: `fc${Date.now()}`, url: URL.createObjectURL(foto) }
      lista.push(nova)
      return json(nova, 201)
    },
  },
  {
    metodo: 'GET', sub: '/contato',
    responder: (f, { token }) => {
      const { ehMotorista, ehContratante } = quemParticipa(f, token)
      if (!ehMotorista && !ehContratante) return problema(403, 'Você não tem acesso a isso', 'Só quem participa do frete vê o contato.')
      if (f.status === 'PUBLICADO' || f.status === 'PROPOSTA_ENVIADA') return problema(422, 'Não deu para continuar', 'O contato aparece depois que o frete fecha.')
      if (f.status === 'PAGO' || f.status === 'CANCELADO') return problema(422, 'Não deu para continuar', 'Este frete já terminou.')
      const contato = contatoDoOutroLado(f, ehContratante)
      return contato ? json(contato) : problema(404, 'Sem contato', 'Este frete ainda não tem com quem falar.')
    },
  },
  { metodo: 'GET', sub: '/propostas', responder: (f) => json(propostas.filter((x) => x.freteId === f.id)) },
  {
    metodo: 'GET', sub: '/pagamento',
    responder: (f) => {
      const pg = pagamentos.find((x) => x.freteId === f.id)
      if (pg?.status === 'PENDENTE' && (consultasPix[f.id] = (consultasPix[f.id] ?? 0) + 1) >= 3) {
        Object.assign(pg, { status: 'RETIDO', pagoEm: iso(0) })
      }
      return pg ? json(pg) : problema(404, 'Sem cobrança', 'Ainda não há cobrança para este frete.')
    },
  },
  {
    metodo: 'POST', sub: '/pagamento',
    responder: (f) => {
      const existente = pagamentos.find((x) => x.freteId === f.id)
      if (existente) return json(existente)
      const total = f.valorAcordado ?? f.valorTotal ?? 0
      const pix = pagamento(f.id, total, f.adiantamentoPercentual ?? 0, 'PENDENTE')
      const novo = { ...pix, pixCopiaECola: `00020126580014br.gov.bcb.pix0136demo-${f.id}-fretai5204000053039865406${pix.valorCobrado.toFixed(2)}5802BR6304ABCD` }
      pagamentos.push(novo)
      return json(novo, 201)
    },
  },
  { metodo: 'GET', sub: '/estadia/pagamento', responder: (f, { token }) => pixDaEstadia(f, token) },
  { metodo: 'POST', sub: '/estadia/pagamento', responder: (f, { token }) => gerarPixDaEstadia(f, token) },
  {
    metodo: 'POST', sub: '/propostas',
    responder: (f, { b, token }) => {
      if (token === 'demo-motorista' && !rostoConferido(M1)) return rostoNecessario()
      const recusa = naoLeva(f, b.veiculoId)
      if (recusa) return recusa
      if (f.cliente && Number(b.adiantamentoPercentual ?? 0) > 0) return problema(422, 'Não dá para fazer isso agora', 'Em frete de pessoa física o valor inteiro sai depois da entrega.')
      const nova = proposta({ id: `p${propostas.length + 1}`, freteId: f.id, motoristaId: M1, veiculoId: String(b.veiculoId ?? 'v1'), valor: Number(b.valor), adiant: Number(b.adiantamentoPercentual ?? 0), quando: 0 })
      propostas.push(nova)
      if (f.status === 'PUBLICADO') { registrar(f.id, f.status, 'PROPOSTA_ENVIADA', 'MOTORISTA'); f.status = 'PROPOSTA_ENVIADA' }
      return json(nova, 201)
    },
  },
  {
    metodo: 'POST', sub: '/aceite',
    responder: (f, { b }) => {
      if (!rostoConferido(M1)) return rostoNecessario()
      if (f.valorACombinar) return problema(422, 'Frete a combinar', 'Frete sem valor só fecha por proposta.')
      const recusa = naoLeva(f, b.veiculoId)
      if (recusa) return recusa
      registrar(f.id, f.status, 'ACEITO', 'MOTORISTA')
      encerrarPropostas(f.id)
      const v = veiculos.find((x) => x.id === b.veiculoId) ?? veiculos[0]
      Object.assign(f, {
        status: 'ACEITO', aceitoEm: iso(0), valorAcordado: f.valorTotal, adiantamentoPercentual: f.adiantamentoAnunciado, veiculo: resumoVeiculo(v.id),
        motorista: { id: M1, nome: perfisMotorista[M1].nome, tipoVeiculo: v.categoria, placa: v.placa },
      })
      return json(f)
    },
  },
  { metodo: 'POST', sub: '/chegada', responder: (f) => marcarChegada(f) },
  {
    metodo: 'POST', sub: '/inicio',
    responder: (f) => {
      if (f.status !== 'ACEITO') return problema(409, 'Transição inválida', 'Só dá para iniciar a viagem de um frete aceito.')
      if (f.exigirRostoNaSaida && !saidaDe(f.id).conferida) {
        return problema(422, 'Tire a selfie', 'Este frete pede a conferência do rosto na saída. Tire a selfie antes de iniciar.')
      }
      ;(eventos[f.id] ??= []).push({ ...ev(f.status, 'EM_TRANSITO', 'MOTORISTA', 0), observacao: f.exigirRostoNaSaida ? 'Rosto conferido na saída.' : null })
      f.status = 'EM_TRANSITO'
      const coleta = f.estadia?.coleta
      if (coleta && !coleta.saida) coleta.saida = new Date().toISOString()
      const pg = pagamentos.find((x) => x.freteId === f.id)
      if (pg?.status === 'RETIDO') { pg.status = 'ADIANTAMENTO_LIBERADO'; pg.adiantamentoLiberadoEm = iso(0) }
      return json(f)
    },
  },
  {
    metodo: 'POST', sub: '/cancelamento',
    responder: (f, { b, token }) => {
      if (!['PUBLICADO', 'PROPOSTA_ENVIADA', 'ACEITO'].includes(f.status)) {
        return problema(409, 'Transição inválida', 'Não é possível cancelar: o frete já saiu para entrega, foi concluído ou já está cancelado.')
      }
      const motivo = String(b.motivo ?? '').trim()
      if (!motivo) return json({ title: 'Confira os campos', detail: 'Informe o motivo do cancelamento.', status: 400, erros: { motivo: 'Informe o motivo do cancelamento.' } }, 400)
      ;(eventos[f.id] ??= []).push({ ...ev(f.status, 'CANCELADO', token === 'demo-motorista' ? 'MOTORISTA' : token === 'demo-cliente' ? 'CLIENTE' : 'EMPRESA', 0), observacao: motivo })
      Object.assign(f, { status: 'CANCELADO', motivoCancelamento: motivo, concluidoEm: iso(0) })
      fecharConta(f.estadia, token !== 'demo-motorista')
      encerrarPropostas(f.id)
      const pg = pagamentos.find((x) => x.freteId === f.id)
      if (pg && pg.status !== 'PENDENTE') { pg.status = 'ESTORNADO'; pg.estornadoEm = iso(0) }
      return json(f)
    },
  },
]

export const rotaDoFrete: Rota<Autenticado> = {
  caminho: /^\/api\/fretes\/([^/]+)(\/[a-z]+|\/estadia\/pagamento)?$/,
  responder: (c, m) => {
    const f = fretes.find((x) => x.id === m[1])
    if (!f) return problema(404, 'Frete não encontrado', 'Esse frete não existe ou foi removido.')
    const sub = m[2] ?? ''
    const rota = rotasDoFrete.find((r) => (!r.metodo || r.metodo === c.metodo) && r.sub === sub)
    return rota ? rota.responder(f, c) : null
  },
}

/** A entrega fecha a conta da estadia e abre o prazo de contestação do saldo. */
function entregar(f: Frete, contestacaoAte: string) {
  Object.assign(f, { status: 'ENTREGUE', concluidoEm: iso(0) })
  fecharConta(f.estadia, true)
  const pg = pagamentos.find((x) => x.freteId === f.id)
  if (pg) pg.saldoLiberavelApos = contestacaoAte
}

/** Confirma na terceira consulta, como o Pix do frete, e na seguinte já está com o motorista. */
function pixDaEstadia(f: Frete, token: string): Response {
  const { ehMotorista, ehContratante } = quemParticipa(f, token)
  if (!ehMotorista && !ehContratante) return problema(403, 'Você não tem acesso a isso', 'Só quem participa do frete vê o pagamento da estadia.')
  const c = cobrancasEstadia.find((x) => x.freteId === f.id)
  if (!c) return problema(404, 'Não encontramos isso', 'A estadia deste frete ainda não tem cobrança.')
  if (c.status === 'RETIDO') Object.assign(c, { status: 'LIBERADO', repassadoEm: iso(0) })
  if (c.status === 'PENDENTE' && (consultasPix[c.id] = (consultasPix[c.id] ?? 0) + 1) >= 3) {
    Object.assign(c, { status: 'RETIDO', pagoEm: iso(0), pixCopiaECola: null })
  }
  return json(c)
}

function gerarPixDaEstadia(f: Frete, token: string): Response {
  if (!quemParticipa(f, token).ehContratante) return problema(403, 'Você não tem acesso a isso', 'Só quem contratou o frete gera a cobrança da estadia.')
  if (!['ENTREGUE', 'PAGO', 'CANCELADO'].includes(f.status)) return problema(409, 'Não dá para fazer isso agora', 'A estadia é cobrada depois da entrega, com o tempo parado já fechado.')
  const devida = estadiaDevida(f)
  if (devida <= 0) return problema(422, 'Não deu para continuar', 'Este frete não tem estadia a pagar.')
  if (cobrancasEstadia.some((x) => x.freteId === f.id)) return problema(409, 'Conflito', 'A estadia deste frete já tem uma cobrança.')
  const nova = { ...cobrancaDaEstadia(f.id, devida), pixCopiaECola: `00020126580014br.gov.bcb.pix0136demo-estadia-${f.id}5204000053039865406${devida.toFixed(2)}5802BR6304ABCD` }
  cobrancasEstadia.push(nova)
  return json(nova, 201)
}

/** Estadia da demonstração: Lei 11.442/2007, R$ 2,50 por tonelada/hora depois de 5 h, pelo tamanho do veículo. */
function marcarChegada(f: Frete): Response {
  const onde = f.status === 'ACEITO' ? 'coleta' : f.status === 'EM_TRANSITO' ? 'entrega' : null
  if (!onde) return problema(422, 'Não deu para continuar', 'A chegada vale com o frete aceito (na coleta) ou em trânsito (na entrega).')
  const caminhao = f.motorista?.tipoVeiculo === 'CAMINHAO'
  const e = (f.estadia ??= { coleta: null, entrega: null, capacidadeKg: caminhao ? 30000 : 1500, baseCapacidade: caminhao ? 'VEICULO' : 'CATEGORIA', valorToneladaHora: 2.5, franquiaHoras: 5, total: 0, aPagar: null })
  if (e[onde]) return problema(422, 'Não deu para continuar', `A chegada na ${onde} já foi registrada.`)
  e[onde] = { chegada: new Date().toISOString(), saida: null, minutos: 0, horasCobradas: 0, valor: 0 }
  ;(eventos[f.id] ??= []).push({ ...ev(f.status, f.status, 'MOTORISTA', 0), observacao: `Motorista chegou ao endereço de ${onde}. A estadia conta depois de 5 h.` })
  return json(f)
}

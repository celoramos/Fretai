/** Os dados de exemplo da demonstração: pessoas, veículos, fretes, propostas, pagamentos e eventos. */
import { precoNoDia, verificarData } from './calendario.ts'
import { estadia } from './estadia.ts'
import { dia, iso } from './relogio.ts'
import { comTaxa, TAXAS } from '../../taxa.ts'
import type { CobrancaEstadia, Endereco, EventoFrete, Frete, Pagamento, PerfilEmpresa, PerfilMotorista, Proposta, StatusFrete, Veiculo } from '../tipos'

export const E1 = 'e1000000-0000-0000-0000-000000000001'
export const E2 = 'e1000000-0000-0000-0000-000000000002'
export const E3 = 'e1000000-0000-0000-0000-000000000003'
export const M1 = 'a1000000-0000-0000-0000-000000000001'
export const M2 = 'a1000000-0000-0000-0000-000000000002'
export const M3 = 'a1000000-0000-0000-0000-000000000003'
export const U_EMPRESA = 'b1000000-0000-0000-0000-000000000001'
export const U_ADMIN = 'c1000000-0000-0000-0000-000000000001'
export const U_CLIENTE = 'd1000000-0000-0000-0000-000000000001'

export { dia, iso }
export const data = (d: number) => dia(d).toISOString().slice(0, 10)

/** Endereço de exemplo: sempre com coordenadas, ao contrário do Endereco da API. */
export type EnderecoComGps = Endereco & { latitude: number; longitude: number }

/** A distância em linha reta que a demonstração usa (graus em km, sem curva da estrada). */
export const distanciaReta = (a: Endereco, z: Endereco) =>
  Math.hypot((Number(a.latitude) - Number(z.latitude)) * 111, (Number(a.longitude) - Number(z.longitude)) * 102)

export function endereco({ cidade, uf, cep, logradouro, lat, lng }: { cidade: string; uf: string; cep: string; logradouro: string; lat: number; lng: number }): EnderecoComGps {
  return {
    cep, logradouro, numero: '1200', complemento: null, bairro: 'Distrito Industrial', cidade, uf,
    pontoReferencia: null, enderecoCompleto: `${logradouro}, 1200 - Distrito Industrial, ${cidade}/${uf}`,
    latitude: lat, longitude: lng,
  }
}

/** Endereço de casa, para os fretes do cliente pessoa física (o de cima é de galpão). */
export function casa({ cidade, uf, cep, logradouro, numero, complemento, bairro, lat, lng }: {
  cidade: string; uf: string; cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string; lat: number; lng: number
}): EnderecoComGps {
  return {
    cep, logradouro, numero, complemento, bairro, cidade, uf, pontoReferencia: null,
    enderecoCompleto: `${logradouro}, ${numero}${complemento ? `, ${complemento}` : ''} - ${bairro}, ${cidade}/${uf}`,
    latitude: lat, longitude: lng,
  }
}

export const clientes = { [U_CLIENTE]: { id: U_CLIENTE, nome: 'Paula Andrade' } }

export const empresas = {
  [E1]: { id: E1, razaoSocial: 'Cerâmica Paulista Ltda', nomeFantasia: 'Cerâmica Paulista', tipo: 'EMBARCADOR' as const },
  [E2]: { id: E2, razaoSocial: 'Rota Norte Agenciamento de Cargas Ltda', nomeFantasia: 'Rota Norte', tipo: 'AGENCIADOR' as const },
  [E3]: { id: E3, razaoSocial: 'Grãos do Cerrado S.A.', nomeFantasia: null, tipo: 'EMBARCADOR' as const },
}

export const perfisEmpresa: Record<string, PerfilEmpresa> = {
  [E1]: { ...empresas[E1], naPlataformaDesde: '2025-03-11T12:00:00Z', mediaNotas: 4.8, quantidadeAvaliacoes: 112, fretesPublicados: 164, fretesConcluidos: 131, percentualSaldosPagosEmDia: 96, cobrancasConsideradas: 128 },
  [E2]: { ...empresas[E2], naPlataformaDesde: '2026-08-02T12:00:00Z', mediaNotas: 3.9, quantidadeAvaliacoes: 14, fretesPublicados: 40, fretesConcluidos: 12, percentualSaldosPagosEmDia: 71, cobrancasConsideradas: 12 },
  [E3]: { ...empresas[E3], naPlataformaDesde: '2026-10-20T12:00:00Z', mediaNotas: null, quantidadeAvaliacoes: 0, fretesPublicados: 2, fretesConcluidos: 0, percentualSaldosPagosEmDia: null, cobrancasConsideradas: 0 },
}

export const perfisMotorista: Record<string, PerfilMotorista> = {
  [M1]: { id: M1, nome: 'João Batista Ferreira', naPlataformaDesde: '2025-06-01T12:00:00Z', mediaNotas: 4.9, quantidadeAvaliacoes: 58, fretesConcluidos: 61, documentosVerificados: ['CNH', 'CRLV'], rostoConferido: false, rostoConferidoEm: null, habilitadoAntt: false },
  [M2]: { id: M2, nome: 'Marcos Vinícius Rocha', naPlataformaDesde: '2026-02-14T12:00:00Z', mediaNotas: 4.6, quantidadeAvaliacoes: 21, fretesConcluidos: 23, documentosVerificados: ['CNH', 'CRLV'], rostoConferido: true, rostoConferidoEm: '2026-02-15T12:00:00Z', habilitadoAntt: true },
  // Motorista nova: um frete terminado (f17) e a nota que a cliente deu por ele, para o perfil bater com a tela do frete.
  [M3]: { id: M3, nome: 'Ana Paula Siqueira', naPlataformaDesde: '2026-09-30T12:00:00Z', mediaNotas: 5, quantidadeAvaliacoes: 1, fretesConcluidos: 1, documentosVerificados: ['CNH'], rostoConferido: false, rostoConferidoEm: null, habilitadoAntt: false },
}

export const caminhao = (modelo: string) => ({ categoria: 'CAMINHAO' as const, modelo })
export const semCaminhao = { rntrc: null, tipo: null, carroceria: null, numeroEixos: null, rastreador: false }
export const veiculos: Veiculo[] = [
  { id: 'v1', motoristaId: M1, placa: 'ABC1D23', ...caminhao('Scania R 450'), rntrc: '045821937', tipo: 'CARRETA', carroceria: 'SIDER', numeroEixos: 5, rastreador: true, criadoEm: iso(-300) },
  { id: 'v2', motoristaId: M1, placa: 'FRT2E45', ...caminhao('VW Constellation'), rntrc: '045821937', tipo: 'TRUCK', carroceria: 'BAU', numeroEixos: 3, rastreador: false, criadoEm: iso(-120) },
  { id: 'v3', motoristaId: M2, placa: 'QWE4R56', ...caminhao('Volvo FH 540'), rntrc: '051234880', tipo: 'CARRETA_LS', carroceria: 'SIDER', numeroEixos: 6, rastreador: true, criadoEm: iso(-200) },
  { id: 'v4', motoristaId: M3, placa: 'RTY7U89', ...caminhao('Mercedes Actros'), rntrc: '060011422', tipo: 'CARRETA', carroceria: 'SIDER', numeroEixos: 5, rastreador: false, criadoEm: iso(-30) },
  // Veículos pequenos: são eles que pegam a mudança e a entrega avulsa do cliente pessoa física.
  { id: 'v5', motoristaId: M3, placa: 'MUD5A12', categoria: 'VAN', modelo: 'Fiat Ducato', ...semCaminhao, criadoEm: iso(-20) },
  { id: 'v6', motoristaId: M2, placa: 'TRE3Q44', ...caminhao('Hyundai HR'), rntrc: '051234880', tipo: 'TRES_QUARTOS', carroceria: 'BAU', numeroEixos: 2, rastreador: false, criadoEm: iso(-90) },
  { id: 'v7', motoristaId: M1, placa: 'VAN7M01', categoria: 'VAN', modelo: 'Renault Master', ...semCaminhao, criadoEm: iso(-60) },
]
/** null quando o veículo não existe (id que não é de ninguém): a proposta fica sem veículo em vez de quebrar a demonstração. */
export const resumoVeiculo = (id: string) => {
  const v = veiculos.find((x) => x.id === id)
  if (!v) return null
  return { id: v.id, placa: v.placa, categoria: v.categoria, modelo: v.modelo, tipo: v.tipo, carroceria: v.carroceria, numeroEixos: v.numeroEixos, rastreador: v.rastreador }
}

export function frete(parcial: Partial<Frete> & Pick<Frete, 'id' | 'coleta' | 'entrega'>): Frete {
  const status = parcial.status ?? 'PUBLICADO'
  const dataColeta = parcial.dataColeta ?? data(2)
  const { feriado, nomeFeriado, domingo } = verificarData(dataColeta)
  return {
    status, statusDescricao: status, cliente: null, empresa: empresas[E1], motorista: null, veiculo: null,
    nomeDestinatario: 'Recebimento - Doca 3', telefoneDestinatario: '(21) 3333-4410',
    descricaoCarga: 'Pisos cerâmicos paletizados', especieCarga: 'Paletes', tipoCargaAntt: 'CARGA_GERAL', categoriaVeiculo: null, tipoCarga: null, pesoKg: 27000,
    valor: null, valorACombinar: false,
    veiculosAceitos: ['CARRETA', 'CARRETA_LS'], carroceriasAceitas: ['SIDER', 'BAU'], exigeRastreador: true,
    complemento: false, exigirRostoNaSaida: false, publicadoPorAgenciador: false, dataColeta, feriado, nomeFeriado,
    domingo, distanciaKm: null, distanciaEstimada: false, adiantamentoAnunciado: 0,
    taxaPercentual: (parcial.cliente ? TAXAS.pessoaFisica : TAXAS.empresa) ?? 0, valorAcordado: null, adiantamentoPercentual: null,
    prazoEntrega: null, preco: null, motivoCancelamento: null, criadoEm: iso(-1), aceitoEm: null, concluidoEm: null,
    pagoEm: null, ...parcial, ...precoNoDia(parcial.valor ?? null, feriado),
  }
}

export const campinas = endereco({ cidade: 'Campinas', uf: 'SP', cep: '13069-380', logradouro: 'Rod. Anhanguera, km 98', lat: -22.85, lng: -47.09 })
export const rio = endereco({ cidade: 'Rio de Janeiro', uf: 'RJ', cep: '20931-000', logradouro: 'Av. Brasil', lat: -22.87, lng: -43.26 })
export const jundiai = endereco({ cidade: 'Jundiaí', uf: 'SP', cep: '13213-000', logradouro: 'Av. Antonio Frederico Ozanan', lat: -23.17, lng: -46.9 })
export const curitiba = endereco({ cidade: 'Curitiba', uf: 'PR', cep: '81460-000', logradouro: 'Rod. BR-116', lat: -25.5, lng: -49.24 })
export const cuiaba = endereco({ cidade: 'Cuiabá', uf: 'MT', cep: '78098-000', logradouro: 'Av. Fernando Corrêa da Costa', lat: -15.6, lng: -56.06 })
export const belem = endereco({ cidade: 'Belém', uf: 'PA', cep: '66640-000', logradouro: 'Rod. Augusto Montenegro', lat: -1.37, lng: -48.45 })
export const sorocaba = endereco({ cidade: 'Sorocaba', uf: 'SP', cep: '18087-000', logradouro: 'Av. Ipanema', lat: -23.47, lng: -47.48 })
export const bh = endereco({ cidade: 'Belo Horizonte', uf: 'MG', cep: '31270-000', logradouro: 'Anel Rodoviário', lat: -19.88, lng: -43.97 })
export const limeira = endereco({ cidade: 'Limeira', uf: 'SP', cep: '13486-000', logradouro: 'Rod. Anhanguera, km 148', lat: -22.58, lng: -47.4 })
export const sjc = endereco({ cidade: 'São José dos Campos', uf: 'SP', cep: '12238-000', logradouro: 'Rod. Presidente Dutra, km 147', lat: -23.2, lng: -45.88 })
export const piracicaba = endereco({ cidade: 'Piracicaba', uf: 'SP', cep: '13412-000', logradouro: 'Av. Comendador Leopoldo Dedini', lat: -22.73, lng: -47.64 })
export const santos = endereco({ cidade: 'Santos', uf: 'SP', cep: '11095-000', logradouro: 'Av. Engenheiro Augusto Barata', lat: -23.93, lng: -46.33 })
export const joinville = endereco({ cidade: 'Joinville', uf: 'SC', cep: '89219-000', logradouro: 'Rua Dona Francisca', lat: -26.26, lng: -48.85 })
export const araucaria = endereco({ cidade: 'Araucária', uf: 'PR', cep: '83707-000', logradouro: 'Rod. do Xisto, km 18', lat: -25.59, lng: -49.4 })

export const exemplo = { coeficientesDeExemplo: true, eixosConsiderados: 5 }

export const cambui = casa({ cidade: 'Campinas', uf: 'SP', cep: '13025-320', logradouro: 'Rua Coronel Quirino', numero: '850', complemento: 'Apto 42', bairro: 'Cambuí', lat: -22.896, lng: -47.055 })
export const vergueiro = casa({ cidade: 'Sorocaba', uf: 'SP', cep: '18035-400', logradouro: 'Rua Padre Luiz', numero: '311', complemento: null, bairro: 'Jardim Vergueiro', lat: -23.49, lng: -47.47 })
export const perdizes = casa({ cidade: 'São Paulo', uf: 'SP', cep: '05014-000', logradouro: 'Rua Monte Alegre', numero: '1200', complemento: 'Apto 81', bairro: 'Perdizes', lat: -23.536, lng: -46.677 })
export const anhangabau = casa({ cidade: 'Jundiaí', uf: 'SP', cep: '13208-090', logradouro: 'Rua do Retiro', numero: '47', complemento: 'Casa 2', bairro: 'Anhangabaú', lat: -23.18, lng: -46.89 })

/** Frete pontual do cliente: qualquer veículo, sem carga ANTT e sem piso, como o da API. */
export function freteCliente(parcial: Partial<Frete> & Pick<Frete, 'id' | 'coleta' | 'entrega'>): Frete {
  return frete({ empresa: null, cliente: clientes[U_CLIENTE], especieCarga: null, tipoCargaAntt: null, veiculosAceitos: [], carroceriasAceitas: [],
    exigeRastreador: false, preco: null, ...parcial })
}

export const fretes: Frete[] = [
  frete({ id: 'f1', coleta: campinas, entrega: rio, valor: 4850, adiantamentoAnunciado: 40, distanciaKm: 430, status: 'PROPOSTA_ENVIADA',
    preco: { ...exemplo, pisoMinimo: 3920, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 10.9 } }),
  frete({ id: 'f2', coleta: jundiai, entrega: curitiba, valor: 5200, valorAcordado: 5100, adiantamentoPercentual: 40,
    distanciaKm: 470, status: 'EM_TRANSITO', motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' },
    veiculo: resumoVeiculo('v1'), aceitoEm: iso(-2), dataColeta: data(-1), prazoEntrega: data(1),
    preco: { ...exemplo, pisoMinimo: 4210, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 10.6 } }),
  frete({ id: 'f3', coleta: cuiaba, entrega: belem, empresa: empresas[E3], valorACombinar: true, distanciaKm: 2940, distanciaEstimada: true,
    descricaoCarga: 'Soja em grãos', especieCarga: 'Granel', tipoCargaAntt: 'GRANEL_SOLIDO', pesoKg: 37000,
    veiculosAceitos: ['BITREM', 'RODOTREM'], carroceriasAceitas: ['GRANELEIRO'], exigeRastreador: false, dataColeta: data(5),
    preco: { coeficientesDeExemplo: true, eixosConsiderados: 7, pisoMinimo: 24890, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: null } }),
  frete({ id: 'f4', coleta: sorocaba, entrega: bh, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 11900,
    distanciaKm: 600, descricaoCarga: 'Eletrônicos', exigeRastreador: false, complemento: true,
    preco: { ...exemplo, pisoMinimo: 5180, abaixoDoPiso: false, acimaDaMedia: true, mediaRotaPorKm: 10.2 } }),
  frete({ id: 'f5', coleta: limeira, entrega: sjc, valor: 2100, distanciaKm: 240, dataColeta: data(3),
    preco: { ...exemplo, pisoMinimo: 2380, abaixoDoPiso: true, acimaDaMedia: false, mediaRotaPorKm: 10.4 } }),
  frete({ id: 'f6', exigirRostoNaSaida: true, coleta: piracicaba, entrega: santos, valor: 2900, valorAcordado: 2900, adiantamentoPercentual: 50,
    distanciaKm: 260, status: 'ACEITO', motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' },
    veiculo: resumoVeiculo('v1'), aceitoEm: iso(-0.2), dataColeta: data(1), prazoEntrega: data(2),
    preco: { ...exemplo, pisoMinimo: 2510, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 11.1 } }),
  frete({ id: 'f7', coleta: campinas, entrega: curitiba, valor: 5600, valorAcordado: 5450, adiantamentoPercentual: 30,
    distanciaKm: 510, status: 'PAGO', motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'QWE4R56' },
    veiculo: resumoVeiculo('v3'), criadoEm: iso(-12), aceitoEm: iso(-11), concluidoEm: iso(-8), pagoEm: iso(-7), dataColeta: data(-10),
    preco: { ...exemplo, pisoMinimo: 4560, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 10.8 } }),
  frete({ id: 'f8', coleta: sorocaba, entrega: santos, valor: 2300, valorAcordado: 2300, adiantamentoPercentual: 40,
    distanciaKm: 120, status: 'ENTREGUE', motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' },
    veiculo: resumoVeiculo('v1'), criadoEm: iso(-3), aceitoEm: iso(-2.5), concluidoEm: iso(-0.2), dataColeta: data(-1),
    estadia: estadia(30000, { saida: -1, horas: 8.4 }, { saida: -0.2, horas: 1.2 }),
    descricaoCarga: 'Revestimentos cerâmicos', preco: { ...exemplo, pisoMinimo: 1490, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 11.4 } }),
  frete({ id: 'f9', coleta: araucaria, entrega: joinville, empresa: empresas[E3], valor: 2650, adiantamentoAnunciado: 70, distanciaKm: 140, dataColeta: data(2),
    descricaoCarga: 'Bobinas de papel', especieCarga: 'Bobinas', veiculosAceitos: ['CARRETA', 'CARRETA_LS'], carroceriasAceitas: ['SIDER', 'GRADE_BAIXA'],
    exigeRastreador: false, preco: { ...exemplo, pisoMinimo: 1720, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 17.9 } }),
  frete({ id: 'f10', exigirRostoNaSaida: true, coleta: santos, entrega: campinas, valor: 2250, distanciaKm: 160, dataColeta: data(1),
    descricaoCarga: 'Contêiner de 20 pés vazio', especieCarga: 'Contêiner', tipoCargaAntt: 'CONTEINERIZADA', pesoKg: 2300,
    veiculosAceitos: ['CARRETA', 'CARRETA_LS'], carroceriasAceitas: [], exigeRastreador: true,
    preco: { ...exemplo, pisoMinimo: 1810, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 13.6 } }),
  // De outra empresa e outro motorista: só aparece para o administrador, na fila de contestações.
  frete({ id: 'f11', coleta: curitiba, entrega: joinville, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 3100,
    valorAcordado: 3100, adiantamentoPercentual: 30, distanciaKm: 130, status: 'ENTREGUE', descricaoCarga: 'Peças automotivas em caixas',
    motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'QWE4R56' }, veiculo: resumoVeiculo('v3'),
    criadoEm: iso(-4), aceitoEm: iso(-3.5), concluidoEm: iso(-1.2), dataColeta: data(-2),
    preco: { ...exemplo, pisoMinimo: 1640, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 12.1 } }),
  // Os três fretes da cliente demo, um em cada momento em que ela tem de agir: propostas, Pix e entrega.
  freteCliente({ id: 'f12', coleta: cambui, entrega: vergueiro, status: 'PROPOSTA_ENVIADA', categoriaVeiculo: 'VAN', tipoCarga: 'MUDANCA', valor: 900, distanciaKm: 92,
    distanciaEstimada: true, descricaoCarga: 'Mudança: geladeira, fogão, sofá e 15 caixas', pesoKg: 450, dataColeta: data(4),
    nomeDestinatario: 'Paula Andrade', telefoneDestinatario: '15988776655', criadoEm: iso(-0.6) }),
  freteCliente({ id: 'f13', exigirRostoNaSaida: true, coleta: perdizes, entrega: cambui, status: 'ACEITO', categoriaVeiculo: 'VAN', tipoCarga: 'MOVEIS', valor: 750, valorAcordado: 750,
    adiantamentoPercentual: 0, distanciaKm: 98, distanciaEstimada: true, descricaoCarga: 'Piano vertical', pesoKg: 280, dataColeta: data(2),
    nomeDestinatario: 'Paula Andrade', telefoneDestinatario: '19988776655', prazoEntrega: data(2), criadoEm: iso(-2), aceitoEm: iso(-0.1),
    motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'TRE3Q44' }, veiculo: resumoVeiculo('v6') }),
  freteCliente({ id: 'f14', coleta: cambui, entrega: anhangabau, status: 'ENTREGUE', categoriaVeiculo: 'UTILITARIO', tipoCarga: 'MOVEIS', valor: 380, valorAcordado: 380,
    adiantamentoPercentual: 0, distanciaKm: 42, distanciaEstimada: true, descricaoCarga: 'Máquina de lavar e 6 caixas', pesoKg: 120,
    dataColeta: data(-1), nomeDestinatario: 'Lúcia Andrade', telefoneDestinatario: '11977665544', criadoEm: iso(-5), aceitoEm: iso(-4.5),
    concluidoEm: iso(-0.3), motorista: { id: M3, nome: 'Ana Paula Siqueira', tipoVeiculo: 'VAN', placa: 'MUD5A12' }, veiculo: resumoVeiculo('v5'),
    estadia: estadia(1500, { saida: -1, horas: 0.4 }, { saida: -0.3, horas: 7.5 }) }),
  // Mais uma etapa cada: procurando motorista, em viagem, terminado e cancelado.
  freteCliente({ id: 'f15', coleta: perdizes, entrega: anhangabau, status: 'PUBLICADO', categoriaVeiculo: 'UTILITARIO', tipoCarga: 'CAIXAS',
    valor: 320, distanciaKm: 61, distanciaEstimada: true, descricaoCarga: 'Seis caixas de livros e uma estante desmontada',
    pesoKg: 200, dataColeta: data(3), nomeDestinatario: 'Lúcia Andrade', telefoneDestinatario: '11977665544', criadoEm: iso(-0.05) }),
  freteCliente({ id: 'f16', coleta: cambui, entrega: perdizes, status: 'EM_TRANSITO', categoriaVeiculo: 'VAN', tipoCarga: 'MUDANCA',
    valor: 680, valorAcordado: 680, adiantamentoPercentual: 0, distanciaKm: 96, distanciaEstimada: true,
    descricaoCarga: 'Mudança de quitinete: cama, geladeira e 10 caixas', pesoKg: 650, dataColeta: data(0), nomeDestinatario: 'Paula Andrade',
    telefoneDestinatario: '11988776655', prazoEntrega: data(0), criadoEm: iso(-3), aceitoEm: iso(-2.5),
    motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'TRE3Q44' }, veiculo: resumoVeiculo('v6') }),
  freteCliente({ id: 'f17', coleta: vergueiro, entrega: cambui, status: 'PAGO', categoriaVeiculo: 'UTILITARIO', tipoCarga: 'MOVEIS',
    valor: 260, valorAcordado: 260, adiantamentoPercentual: 0, distanciaKm: 90, distanciaEstimada: true,
    descricaoCarga: 'Geladeira duplex', pesoKg: 150, dataColeta: data(-14), nomeDestinatario: 'Paula Andrade', telefoneDestinatario: '19988776655',
    criadoEm: iso(-16), aceitoEm: iso(-15.5), concluidoEm: iso(-14), pagoEm: iso(-13),
    motorista: { id: M3, nome: 'Ana Paula Siqueira', tipoVeiculo: 'VAN', placa: 'MUD5A12' }, veiculo: resumoVeiculo('v5') }),
  freteCliente({ id: 'f18', coleta: anhangabau, entrega: cambui, status: 'CANCELADO', categoriaVeiculo: 'CAMINHAO', tipoCarga: 'OBRA',
    valor: 540, distanciaKm: 44, distanciaEstimada: true, descricaoCarga: 'Tijolos e 20 sacos de cimento', pesoKg: 1500,
    dataColeta: data(-8), nomeDestinatario: 'Paula Andrade', telefoneDestinatario: '19988776655', criadoEm: iso(-9),
    concluidoEm: iso(-8.8), motivoCancelamento: 'Vou mudar a data' }),
  // Perto da base e de bitrem: o motorista de exemplo vê o frete apagado, com o motivo.
  frete({ id: 'f19', coleta: campinas, entrega: santos, empresa: empresas[E3], valor: 3400, distanciaKm: 170,
    descricaoCarga: 'Farelo de soja', especieCarga: 'Granel', tipoCargaAntt: 'GRANEL_SOLIDO', pesoKg: 36000, dataColeta: data(2),
    veiculosAceitos: ['BITREM', 'RODOTREM'], carroceriasAceitas: ['GRANELEIRO'], exigeRastreador: false,
    preco: { coeficientesDeExemplo: true, eixosConsiderados: 7, pisoMinimo: 2980, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: null } }),
  // Fretes que o motorista de exemplo já terminou, de outro contratante: enchem a aba Concluídos e o extrato
  // (um pago há poucos dias, um pago no mês passado e um cancelado depois de fechado). São todos da Rota
  // Norte, que já tem fretes concluídos no perfil; a Grãos do Cerrado continua sendo a empresa sem histórico.
  frete({ id: 'f20', coleta: limeira, entrega: santos, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 3200, valorAcordado: 3200, adiantamentoPercentual: 40,
    distanciaKm: 230, status: 'PAGO', descricaoCarga: 'Fardos de algodão', especieCarga: 'Fardos', exigeRastreador: false,
    motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' }, veiculo: resumoVeiculo('v1'),
    criadoEm: iso(-9), aceitoEm: iso(-8.5), concluidoEm: iso(-6), pagoEm: iso(-5), dataColeta: data(-7),
    preco: { ...exemplo, pisoMinimo: 2240, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 12.8 } }),
  frete({ id: 'f21', coleta: sorocaba, entrega: curitiba, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 4100, valorAcordado: 4100,
    adiantamentoPercentual: 30, distanciaKm: 420, status: 'PAGO', descricaoCarga: 'Peças de reposição em caixas', especieCarga: 'Caixas', exigeRastreador: false,
    motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' }, veiculo: resumoVeiculo('v1'),
    criadoEm: iso(-45), aceitoEm: iso(-44), concluidoEm: iso(-41), pagoEm: iso(-40), dataColeta: data(-42),
    estadia: estadia(30000, { saida: -42, horas: 2 }, { saida: -41, horas: 10.5 }),
    preco: { ...exemplo, pisoMinimo: 3890, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 9.9 } }),
  frete({ id: 'f22', coleta: jundiai, entrega: bh, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 6800, valorAcordado: 6800,
    adiantamentoPercentual: 30, distanciaKm: 580, status: 'CANCELADO', descricaoCarga: 'Bobinas de aço', especieCarga: 'Bobinas', exigeRastreador: false,
    motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' }, veiculo: resumoVeiculo('v1'),
    criadoEm: iso(-20), aceitoEm: iso(-19), concluidoEm: iso(-18), dataColeta: data(-17), motivoCancelamento: 'A carga não ficou pronta na data',
    preco: { ...exemplo, pisoMinimo: 5310, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 11.6 } }),
  // Em viagem, com o Pix do adiantamento parado: só aparecem para o administrador, na fila de Pix parados.
  frete({ id: 'f23', coleta: curitiba, entrega: sorocaba, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 3900, valorAcordado: 3900,
    adiantamentoPercentual: 40, distanciaKm: 390, status: 'EM_TRANSITO', descricaoCarga: 'Peças de reposição em caixas', exigeRastreador: false,
    motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'QWE4R56' }, veiculo: resumoVeiculo('v3'),
    criadoEm: iso(-3), aceitoEm: iso(-2), dataColeta: data(-1), prazoEntrega: data(1),
    preco: { ...exemplo, pisoMinimo: 3310, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 9.8 } }),
  frete({ id: 'f24', coleta: jundiai, entrega: joinville, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 4600, valorAcordado: 4600,
    adiantamentoPercentual: 30, distanciaKm: 540, status: 'EM_TRANSITO', descricaoCarga: 'Revestimentos cerâmicos', exigeRastreador: false,
    motorista: { id: M3, nome: 'Ana Paula Siqueira', tipoVeiculo: 'CAMINHAO', placa: 'RTY7U89' }, veiculo: resumoVeiculo('v4'),
    criadoEm: iso(-2.5), aceitoEm: iso(-1.5), dataColeta: data(-1), prazoEntrega: data(1),
    preco: { ...exemplo, pisoMinimo: 4180, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 9.6 } }),
]

/** Distância da base do motorista demo (Campinas) até a coleta de cada frete aberto. */
export const distanciaDaBase: Record<string, number> = { f1: 6, f3: 1290, f4: 46, f5: 22, f10: 38, f12: 4, f15: 12, f19: 18 }

export const propostas: Proposta[] = [
  proposta({ id: 'p1', freteId: 'f1', motoristaId: M1, veiculoId: 'v1', valor: 4850, adiant: 40, quando: -0.5 }),
  proposta({ id: 'p2', freteId: 'f1', motoristaId: M2, veiculoId: 'v3', valor: 4600, adiant: 30, quando: -0.3, obs: 'Posso carregar amanhã cedo.' }),
  proposta({ id: 'p3', freteId: 'f1', motoristaId: M3, veiculoId: 'v4', valor: 4390, adiant: 50, quando: -0.1 }),
  { ...proposta({ id: 'p4', freteId: 'f2', motoristaId: M1, veiculoId: 'v1', valor: 5100, adiant: 40, quando: -2.2 }), status: 'ACEITA', respondidaEm: iso(-2) },
  { ...proposta({ id: 'p5', freteId: 'f6', motoristaId: M1, veiculoId: 'v1', valor: 2900, adiant: 50, quando: -0.4 }), status: 'ACEITA', respondidaEm: iso(-0.2) },
  { ...proposta({ id: 'p6', freteId: 'f8', motoristaId: M1, veiculoId: 'v1', valor: 2300, adiant: 40, quando: -2.6 }), status: 'ACEITA', respondidaEm: iso(-2.5) },
  proposta({ id: 'p7', freteId: 'f12', motoristaId: M3, veiculoId: 'v5', valor: 850, adiant: 30, quando: -0.4, obs: 'Levo um ajudante para carregar. A geladeira vai em pé.' }),
  proposta({ id: 'p8', freteId: 'f12', motoristaId: M2, veiculoId: 'v6', valor: 980, adiant: 0, quando: -0.2 }),
  { ...proposta({ id: 'p9', freteId: 'f13', motoristaId: M2, veiculoId: 'v6', valor: 750, adiant: 0, quando: -1.5 }), status: 'ACEITA', respondidaEm: iso(-0.1) },
  { ...proposta({ id: 'p10', freteId: 'f14', motoristaId: M3, veiculoId: 'v5', valor: 380, adiant: 0, quando: -4.8 }), status: 'ACEITA', respondidaEm: iso(-4.5) },
  { ...proposta({ id: 'p11', freteId: 'f20', motoristaId: M1, veiculoId: 'v1', valor: 3200, adiant: 40, quando: -8.8 }), status: 'ACEITA', respondidaEm: iso(-8.5) },
  { ...proposta({ id: 'p12', freteId: 'f21', motoristaId: M1, veiculoId: 'v1', valor: 4100, adiant: 30, quando: -44.5 }), status: 'ACEITA', respondidaEm: iso(-44) },
  { ...proposta({ id: 'p13', freteId: 'f22', motoristaId: M1, veiculoId: 'v1', valor: 6800, adiant: 30, quando: -19.5 }), status: 'ACEITA', respondidaEm: iso(-19) },
]

export function proposta({ id, freteId, motoristaId, veiculoId, valor, adiant, quando, obs = null }: {
  id: string; freteId: string; motoristaId: string; veiculoId: string; valor: number; adiant: number; quando: number; obs?: string | null
}): Proposta {
  return {
    id, freteId, motorista: { id: motoristaId, nome: perfisMotorista[motoristaId].nome }, veiculo: resumoVeiculo(veiculoId),
    autorPapel: 'MOTORISTA', valor, adiantamentoPercentual: adiant, valorAdiantamento: Math.round(valor * adiant) / 100,
    prazoEntrega: data(4), observacao: obs, status: 'ENVIADA', criadaEm: iso(quando), respondidaEm: null,
  }
}

export const pagamentos: Pagamento[] = [
  pagamento('f2', 5100, 40, 'ADIANTAMENTO_LIBERADO'),
  // Datas na ordem do fluxo: Pix depois do aceite, adiantamento na saída, saldo depois da entrega.
  { ...pagamento('f6', 2900, 50, 'RETIDO'), pagoEm: iso(-0.1) },
  { ...pagamento('f7', 5450, 30, 'LIBERADO'), pagoEm: iso(-11), adiantamentoLiberadoEm: iso(-10) },
  { ...pagamento('f8', 2300, 40, 'ADIANTAMENTO_LIBERADO'), saldoLiberavelApos: iso(0.8) },
  { ...pagamento('f11', 3100, 30, 'ADIANTAMENTO_LIBERADO'), pagoEm: iso(-3.4), adiantamentoLiberadoEm: iso(-3), saldoLiberavelApos: iso(-0.2), saldoBloqueado: true },
  { ...pagamento('f14', 380, 0, 'ADIANTAMENTO_LIBERADO'), pagoEm: iso(-4.4), adiantamentoLiberadoEm: iso(-1), saldoLiberavelApos: iso(0.7) },
  { ...pagamento('f16', 680, 0, 'ADIANTAMENTO_LIBERADO'), pagoEm: iso(-2.4), adiantamentoLiberadoEm: iso(-0.1) },
  { ...pagamento('f17', 260, 0, 'LIBERADO'), pagoEm: iso(-15.4), adiantamentoLiberadoEm: iso(-14.5), saldoLiberadoEm: iso(-13) },
  // Contestação procedente: do saldo de R$ 1.920, R$ 420 voltam para a empresa, e esse Pix está parado.
  { ...pagamento('f20', 3200, 40, 'LIBERADO'), valorSaldo: 1500, valorDevolucao: 420, pagoEm: iso(-8.4), adiantamentoLiberadoEm: iso(-7), saldoLiberadoEm: iso(-5) },
  { ...pagamento('f21', 4100, 30, 'LIBERADO'), pagoEm: iso(-43.9), adiantamentoLiberadoEm: iso(-42), saldoLiberadoEm: iso(-40) },
  // Cancelado antes da saída: o Pix voltou para a empresa e nada foi para o motorista.
  { ...pagamento('f22', 6800, 30, 'ESTORNADO'), pagoEm: iso(-18.8), estornadoEm: iso(-18) },
  { ...pagamento('f23', 3900, 40, 'RETIDO'), pagoEm: iso(-1.8) },
  { ...pagamento('f24', 4600, 30, 'RETIDO'), pagoEm: iso(-1.4) },
]

/** Os Pix de estadia já gerados. Os fretes f8 e f14 devem, e ninguém gerou ainda. */
export const cobrancasEstadia: CobrancaEstadia[] = [
  { ...cobrancaDaEstadia('f21', 450), status: 'LIBERADO', pagoEm: iso(-40.5), repassadoEm: iso(-40.5) },
]

export function cobrancaDaEstadia(freteId: string, valor: number): CobrancaEstadia {
  return { id: `est-${freteId}`, freteId, status: 'PENDENTE', valor, cobrancaId: `cob_est_${freteId}`, pixCopiaECola: null, pixQrCodeBase64: null, vencimento: iso(1), pagoEm: null, repassadoEm: null }
}

export function pagamento(freteId: string, total: number, adiant: number, status: Pagamento['status']): Pagamento {
  const adiantamento = Math.round(total * adiant) / 100
  const soma = comTaxa(total, fretes.find((f) => f.id === freteId)?.taxaPercentual)
  return {
    id: `pg-${freteId}`, freteId, status, valorTotal: total, taxa: soma?.taxa ?? 0, valorCobrado: soma?.total ?? total, valorAdiantamento: adiantamento, valorSaldo: total - adiantamento, valorDevolucao: 0,
    gateway: 'FAKE', cobrancaId: `cob_${freteId}`, pixCopiaECola: null, pixQrCodeBase64: null, vencimento: iso(1),
    pagoEm: status === 'PENDENTE' ? null : iso(-1.5), adiantamentoLiberadoEm: ['ADIANTAMENTO_LIBERADO', 'LIBERADO'].includes(status) ? iso(-1) : null,
    saldoLiberavelApos: null, saldoBloqueado: false, saldoLiberadoEm: status === 'LIBERADO' ? iso(-7) : null, devolvidoEm: null, estornadoEm: null,
  }
}

export const eventos: Record<string, EventoFrete[]> = {
  f1: [ev(null, 'PUBLICADO', 'EMPRESA', -1), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -0.5)],
  f2: [ev(null, 'PUBLICADO', 'EMPRESA', -3), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -2.2), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -2), { ...ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -1), observacao: 'Saída da coleta às 6h10.' }],
  f6: [ev(null, 'PUBLICADO', 'EMPRESA', -1), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -0.4), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -0.2)],
  f7: [ev(null, 'PUBLICADO', 'EMPRESA', -12), ev('PUBLICADO', 'ACEITO', 'EMPRESA', -11), ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -10), ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -8), ev('ENTREGUE', 'PAGO', null, -7)],
  f12: [ev(null, 'PUBLICADO', 'CLIENTE', -0.6), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -0.4)],
  f13: [ev(null, 'PUBLICADO', 'CLIENTE', -2), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -1.5), ev('PROPOSTA_ENVIADA', 'ACEITO', 'CLIENTE', -0.1)],
  f14: [ev(null, 'PUBLICADO', 'CLIENTE', -5), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -4.8), ev('PROPOSTA_ENVIADA', 'ACEITO', 'CLIENTE', -4.5),
    ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -1), { ...ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -0.3), observacao: 'Canhoto digital: recebido por Lúcia Andrade.' }],
  f15: [ev(null, 'PUBLICADO', 'CLIENTE', -0.05)],
  f16: [ev(null, 'PUBLICADO', 'CLIENTE', -3), ev('PUBLICADO', 'ACEITO', 'MOTORISTA', -2.5), { ...ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -0.1), observacao: 'Saída da coleta às 8h.' }],
  f17: [ev(null, 'PUBLICADO', 'CLIENTE', -16), ev('PUBLICADO', 'ACEITO', 'MOTORISTA', -15.5), ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -14.2),
    { ...ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -14), observacao: 'Canhoto digital: recebido por Paula Andrade.' }, ev('ENTREGUE', 'PAGO', null, -13)],
  f18: [ev(null, 'PUBLICADO', 'CLIENTE', -9), { ...ev('PUBLICADO', 'CANCELADO', 'CLIENTE', -8.8), observacao: 'Vou mudar a data' }],
  f19: [ev(null, 'PUBLICADO', 'EMPRESA', -0.4)],
  f20: [ev(null, 'PUBLICADO', 'EMPRESA', -9), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -8.8), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -8.5),
    ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -7), { ...ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -6), observacao: 'Canhoto digital: recebido por Sérgio Nunes.' },
    { ...ev('ENTREGUE', 'ENTREGUE', 'ADMIN', -5.1), observacao: 'Contestação procedente. Do saldo, R$ 1.500,00 para o motorista e R$ 420,00 de volta para quem contratou.' },
    ev('ENTREGUE', 'PAGO', null, -5)],
  f21: [ev(null, 'PUBLICADO', 'EMPRESA', -45), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -44.5), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -44),
    ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -42), { ...ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -41), observacao: 'Canhoto digital: recebido por Débora Lins.' }, ev('ENTREGUE', 'PAGO', null, -40)],
  f22: [ev(null, 'PUBLICADO', 'EMPRESA', -20), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -19.5), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -19),
    { ...ev('ACEITO', 'CANCELADO', 'EMPRESA', -18), observacao: 'A carga não ficou pronta na data' }],
  f8: [ev(null, 'PUBLICADO', 'EMPRESA', -3), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -2.6), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -2.5),
    ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -1), { ...ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -0.2), observacao: 'Canhoto digital: recebido por Carlos Mendes.' }],
}
/** Um evento do histórico; a observação, quando há, entra por cima: { ...ev(...), observacao }. */
export function ev(de: StatusFrete | null, para: StatusFrete, papel: EventoFrete['autorPapel'], quando: number): EventoFrete {
  return { de, para, autorId: null, autorPapel: papel, observacao: null, ocorridoEm: iso(quando) }
}

export function registrar(id: string, de: StatusFrete, para: StatusFrete, papel: EventoFrete['autorPapel']) {
  ;(eventos[id] ??= []).push(ev(de, para, papel, 0))
}

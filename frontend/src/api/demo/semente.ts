/** Os dados de exemplo da demonstração: pessoas, veículos, fretes, propostas, pagamentos e eventos. */
import type { Endereco, EventoFrete, Frete, Pagamento, PerfilEmpresa, PerfilMotorista, Proposta, StatusFrete, Veiculo } from '../tipos'

export const E1 = 'e1000000-0000-0000-0000-000000000001'
export const E2 = 'e1000000-0000-0000-0000-000000000002'
export const E3 = 'e1000000-0000-0000-0000-000000000003'
export const M1 = 'a1000000-0000-0000-0000-000000000001'
export const M2 = 'a1000000-0000-0000-0000-000000000002'
export const M3 = 'a1000000-0000-0000-0000-000000000003'
export const U_EMPRESA = 'b1000000-0000-0000-0000-000000000001'
export const U_ADMIN = 'c1000000-0000-0000-0000-000000000001'
export const U_CLIENTE = 'd1000000-0000-0000-0000-000000000001'

export const dia = (d: number) => new Date(Date.now() + d * 86_400_000)
export const iso = (d: number) => dia(d).toISOString()
export const data = (d: number) => dia(d).toISOString().slice(0, 10)

export function endereco(cidade: string, uf: string, cep: string, logradouro: string, lat: number, lng: number): Endereco {
  return {
    cep, logradouro, numero: '1200', complemento: null, bairro: 'Distrito Industrial', cidade, uf,
    pontoReferencia: null, enderecoCompleto: `${logradouro}, 1200 - Distrito Industrial, ${cidade}/${uf}`,
    latitude: lat, longitude: lng,
  }
}

/** Endereço de casa, para os fretes do cliente pessoa física (o de cima é de galpão). */
export function casa(cidade: string, uf: string, cep: string, logradouro: string, numero: string, complemento: string | null, bairro: string, lat: number, lng: number): Endereco {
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
  [M1]: { id: M1, nome: 'João Batista Ferreira', naPlataformaDesde: '2025-06-01T12:00:00Z', mediaNotas: 4.9, quantidadeAvaliacoes: 58, fretesConcluidos: 61, documentosVerificados: ['CNH', 'CRLV'], rostoConferido: false, rostoConferidoEm: null },
  [M2]: { id: M2, nome: 'Marcos Vinícius Rocha', naPlataformaDesde: '2026-02-14T12:00:00Z', mediaNotas: 4.6, quantidadeAvaliacoes: 21, fretesConcluidos: 23, documentosVerificados: ['CNH', 'CRLV'], rostoConferido: true, rostoConferidoEm: '2026-02-15T12:00:00Z' },
  // Motorista nova: um frete terminado (f17) e a nota que a cliente deu por ele, para o perfil bater com a tela do frete.
  [M3]: { id: M3, nome: 'Ana Paula Siqueira', naPlataformaDesde: '2026-09-30T12:00:00Z', mediaNotas: 5, quantidadeAvaliacoes: 1, fretesConcluidos: 1, documentosVerificados: ['CNH'], rostoConferido: false, rostoConferidoEm: null },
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
export const resumoVeiculo = (id: string) => {
  const v = veiculos.find((x) => x.id === id)!
  return { id: v.id, placa: v.placa, categoria: v.categoria, modelo: v.modelo, tipo: v.tipo, carroceria: v.carroceria, numeroEixos: v.numeroEixos, rastreador: v.rastreador }
}

export function frete(parcial: Partial<Frete> & Pick<Frete, 'id' | 'coleta' | 'entrega'>): Frete {
  const status = parcial.status ?? 'PUBLICADO'
  return {
    status, statusDescricao: status, cliente: null, empresa: empresas[E1], motorista: null, veiculo: null,
    nomeDestinatario: 'Recebimento - Doca 3', telefoneDestinatario: '(21) 3333-4410',
    descricaoCarga: 'Pisos cerâmicos paletizados', especieCarga: 'Paletes', tipoCargaAntt: 'CARGA_GERAL', categoriaVeiculo: null, tipoCarga: null, pesoKg: 27000,
    valor: null, valorACombinar: false, adicionalFeriado: null, valorTotal: null,
    veiculosAceitos: ['CARRETA', 'CARRETA_LS'], carroceriasAceitas: ['SIDER', 'BAU'], exigeRastreador: true,
    complemento: false, exigirRostoNaSaida: false, publicadoPorAgenciador: false, dataColeta: data(2), feriado: false, nomeFeriado: null,
    domingo: false, distanciaKm: null, distanciaEstimada: false, valorAcordado: null, adiantamentoPercentual: null,
    prazoEntrega: null, preco: null, motivoCancelamento: null, criadoEm: iso(-1), aceitoEm: null, concluidoEm: null,
    pagoEm: null, ...parcial,
  }
}

export const campinas = endereco('Campinas', 'SP', '13069-380', 'Rod. Anhanguera, km 98', -22.85, -47.09)
export const rio = endereco('Rio de Janeiro', 'RJ', '20931-000', 'Av. Brasil', -22.87, -43.26)
export const jundiai = endereco('Jundiaí', 'SP', '13213-000', 'Av. Antonio Frederico Ozanan', -23.17, -46.9)
export const curitiba = endereco('Curitiba', 'PR', '81460-000', 'Rod. BR-116', -25.5, -49.24)
export const cuiaba = endereco('Cuiabá', 'MT', '78098-000', 'Av. Fernando Corrêa da Costa', -15.6, -56.06)
export const belem = endereco('Belém', 'PA', '66640-000', 'Rod. Augusto Montenegro', -1.37, -48.45)
export const sorocaba = endereco('Sorocaba', 'SP', '18087-000', 'Av. Ipanema', -23.47, -47.48)
export const bh = endereco('Belo Horizonte', 'MG', '31270-000', 'Anel Rodoviário', -19.88, -43.97)
export const limeira = endereco('Limeira', 'SP', '13486-000', 'Rod. Anhanguera, km 148', -22.58, -47.4)
export const sjc = endereco('São José dos Campos', 'SP', '12238-000', 'Rod. Presidente Dutra, km 147', -23.2, -45.88)
export const piracicaba = endereco('Piracicaba', 'SP', '13412-000', 'Av. Comendador Leopoldo Dedini', -22.73, -47.64)
export const santos = endereco('Santos', 'SP', '11095-000', 'Av. Engenheiro Augusto Barata', -23.93, -46.33)
export const joinville = endereco('Joinville', 'SC', '89219-000', 'Rua Dona Francisca', -26.26, -48.85)
export const araucaria = endereco('Araucária', 'PR', '83707-000', 'Rod. do Xisto, km 18', -25.59, -49.4)

export const exemplo = { coeficientesDeExemplo: true, eixosConsiderados: 5 }

export const cambui = casa('Campinas', 'SP', '13025-320', 'Rua Coronel Quirino', '850', 'Apto 42', 'Cambuí', -22.896, -47.055)
export const vergueiro = casa('Sorocaba', 'SP', '18035-400', 'Rua Padre Luiz', '311', null, 'Jardim Vergueiro', -23.49, -47.47)
export const perdizes = casa('São Paulo', 'SP', '05014-000', 'Rua Monte Alegre', '1200', 'Apto 81', 'Perdizes', -23.536, -46.677)
export const anhangabau = casa('Jundiaí', 'SP', '13208-090', 'Rua do Retiro', '47', 'Casa 2', 'Anhangabaú', -23.18, -46.89)

/** Frete pontual do cliente: qualquer veículo, sem carga ANTT e sem piso, como o da API. */
export function freteCliente(parcial: Partial<Frete> & Pick<Frete, 'id' | 'coleta' | 'entrega'>): Frete {
  return frete({ empresa: null, cliente: clientes[U_CLIENTE], especieCarga: null, tipoCargaAntt: null, veiculosAceitos: [], carroceriasAceitas: [],
    exigeRastreador: false, preco: null, ...parcial })
}

export const fretes: Frete[] = [
  frete({ id: 'f1', coleta: campinas, entrega: rio, valor: 4850, valorTotal: 4850, distanciaKm: 430, status: 'PROPOSTA_ENVIADA',
    preco: { ...exemplo, pisoMinimo: 3920, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 10.9 } }),
  frete({ id: 'f2', coleta: jundiai, entrega: curitiba, valor: 5200, valorTotal: 5200, valorAcordado: 5100, adiantamentoPercentual: 40,
    distanciaKm: 470, status: 'EM_TRANSITO', motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' },
    veiculo: resumoVeiculo('v1'), aceitoEm: iso(-2), dataColeta: data(-1), prazoEntrega: data(1),
    preco: { ...exemplo, pisoMinimo: 4210, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 10.6 } }),
  frete({ id: 'f3', coleta: cuiaba, entrega: belem, empresa: empresas[E3], valorACombinar: true, distanciaKm: 2940, distanciaEstimada: true,
    descricaoCarga: 'Soja em grãos', especieCarga: 'Granel', tipoCargaAntt: 'GRANEL_SOLIDO', pesoKg: 37000,
    veiculosAceitos: ['BITREM', 'RODOTREM'], carroceriasAceitas: ['GRANELEIRO'], exigeRastreador: false, dataColeta: data(5),
    preco: { coeficientesDeExemplo: true, eixosConsiderados: 7, pisoMinimo: 24890, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: null } }),
  frete({ id: 'f4', coleta: sorocaba, entrega: bh, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 11900, valorTotal: 11900,
    distanciaKm: 600, descricaoCarga: 'Eletrônicos', exigeRastreador: false, complemento: true,
    preco: { ...exemplo, pisoMinimo: 5180, abaixoDoPiso: false, acimaDaMedia: true, mediaRotaPorKm: 10.2 } }),
  frete({ id: 'f5', coleta: limeira, entrega: sjc, valor: 2100, valorTotal: 2100, distanciaKm: 240, dataColeta: data(3),
    feriado: true, nomeFeriado: 'Proclamação da República',
    preco: { ...exemplo, pisoMinimo: 2380, abaixoDoPiso: true, acimaDaMedia: false, mediaRotaPorKm: 10.4 } }),
  frete({ id: 'f6', exigirRostoNaSaida: true, coleta: piracicaba, entrega: santos, valor: 2900, valorTotal: 2900, valorAcordado: 2900, adiantamentoPercentual: 50,
    distanciaKm: 260, status: 'ACEITO', motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' },
    veiculo: resumoVeiculo('v1'), aceitoEm: iso(-0.2), dataColeta: data(1), prazoEntrega: data(2),
    preco: { ...exemplo, pisoMinimo: 2510, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 11.1 } }),
  frete({ id: 'f7', coleta: campinas, entrega: curitiba, valor: 5600, valorTotal: 5600, valorAcordado: 5450, adiantamentoPercentual: 30,
    distanciaKm: 510, status: 'PAGO', motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'QWE4R56' },
    veiculo: resumoVeiculo('v3'), criadoEm: iso(-12), aceitoEm: iso(-11), concluidoEm: iso(-8), pagoEm: iso(-7), dataColeta: data(-10),
    preco: { ...exemplo, pisoMinimo: 4560, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 10.8 } }),
  frete({ id: 'f8', coleta: sorocaba, entrega: santos, valor: 2300, valorTotal: 2300, valorAcordado: 2300, adiantamentoPercentual: 40,
    distanciaKm: 120, status: 'ENTREGUE', motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' },
    veiculo: resumoVeiculo('v1'), criadoEm: iso(-3), aceitoEm: iso(-2.5), concluidoEm: iso(-0.2), dataColeta: data(-1),
    descricaoCarga: 'Revestimentos cerâmicos', preco: { ...exemplo, pisoMinimo: 1490, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 11.4 } }),
  frete({ id: 'f9', coleta: araucaria, entrega: joinville, empresa: empresas[E3], valor: 2650, valorTotal: 2650, distanciaKm: 140, dataColeta: data(2),
    descricaoCarga: 'Bobinas de papel', especieCarga: 'Bobinas', veiculosAceitos: ['CARRETA', 'CARRETA_LS'], carroceriasAceitas: ['SIDER', 'GRADE_BAIXA'],
    exigeRastreador: false, preco: { ...exemplo, pisoMinimo: 1720, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 17.9 } }),
  frete({ id: 'f10', exigirRostoNaSaida: true, coleta: santos, entrega: campinas, valor: 2250, valorTotal: 2250, distanciaKm: 160, dataColeta: data(1),
    descricaoCarga: 'Contêiner de 20 pés vazio', especieCarga: 'Contêiner', tipoCargaAntt: 'CONTEINERIZADA', pesoKg: 2300,
    veiculosAceitos: ['CARRETA', 'CARRETA_LS'], carroceriasAceitas: [], exigeRastreador: true,
    preco: { ...exemplo, pisoMinimo: 1810, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 13.6 } }),
  // De outra empresa e outro motorista: só aparece para o administrador, na fila de contestações.
  frete({ id: 'f11', coleta: curitiba, entrega: joinville, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 3100, valorTotal: 3100,
    valorAcordado: 3100, adiantamentoPercentual: 30, distanciaKm: 130, status: 'ENTREGUE', descricaoCarga: 'Peças automotivas em caixas',
    motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'QWE4R56' }, veiculo: resumoVeiculo('v3'),
    criadoEm: iso(-4), aceitoEm: iso(-3.5), concluidoEm: iso(-1.2), dataColeta: data(-2),
    preco: { ...exemplo, pisoMinimo: 1640, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 12.1 } }),
  // Os três fretes da cliente demo, um em cada momento em que ela tem de agir: propostas, Pix e entrega.
  freteCliente({ id: 'f12', coleta: cambui, entrega: vergueiro, status: 'PROPOSTA_ENVIADA', categoriaVeiculo: 'VAN', tipoCarga: 'MUDANCA', valor: 900, valorTotal: 900, distanciaKm: 92,
    distanciaEstimada: true, descricaoCarga: 'Mudança: geladeira, fogão, sofá e 15 caixas', pesoKg: 450, dataColeta: data(4),
    nomeDestinatario: 'Paula Andrade', telefoneDestinatario: '15988776655', criadoEm: iso(-0.6) }),
  freteCliente({ id: 'f13', exigirRostoNaSaida: true, coleta: perdizes, entrega: cambui, status: 'ACEITO', categoriaVeiculo: 'VAN', tipoCarga: 'MOVEIS', valor: 750, valorTotal: 750, valorAcordado: 750,
    adiantamentoPercentual: 30, distanciaKm: 98, distanciaEstimada: true, descricaoCarga: 'Piano vertical', pesoKg: 280, dataColeta: data(2),
    nomeDestinatario: 'Paula Andrade', telefoneDestinatario: '19988776655', prazoEntrega: data(2), criadoEm: iso(-2), aceitoEm: iso(-0.1),
    motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'TRE3Q44' }, veiculo: resumoVeiculo('v6') }),
  freteCliente({ id: 'f14', coleta: cambui, entrega: anhangabau, status: 'ENTREGUE', categoriaVeiculo: 'UTILITARIO', tipoCarga: 'MOVEIS', valor: 380, valorTotal: 380, valorAcordado: 380,
    adiantamentoPercentual: 30, distanciaKm: 42, distanciaEstimada: true, descricaoCarga: 'Máquina de lavar e 6 caixas', pesoKg: 120,
    dataColeta: data(-1), nomeDestinatario: 'Lúcia Andrade', telefoneDestinatario: '11977665544', criadoEm: iso(-5), aceitoEm: iso(-4.5),
    concluidoEm: iso(-0.3), motorista: { id: M3, nome: 'Ana Paula Siqueira', tipoVeiculo: 'VAN', placa: 'MUD5A12' }, veiculo: resumoVeiculo('v5') }),
  // Mais uma etapa cada: procurando motorista, em viagem, terminado e cancelado.
  freteCliente({ id: 'f15', coleta: perdizes, entrega: anhangabau, status: 'PUBLICADO', categoriaVeiculo: 'UTILITARIO', tipoCarga: 'CAIXAS',
    valor: 320, valorTotal: 320, distanciaKm: 61, distanciaEstimada: true, descricaoCarga: 'Seis caixas de livros e uma estante desmontada',
    pesoKg: 200, dataColeta: data(3), nomeDestinatario: 'Lúcia Andrade', telefoneDestinatario: '11977665544', criadoEm: iso(-0.05) }),
  freteCliente({ id: 'f16', coleta: cambui, entrega: perdizes, status: 'EM_TRANSITO', categoriaVeiculo: 'VAN', tipoCarga: 'MUDANCA',
    valor: 680, valorTotal: 680, valorAcordado: 680, adiantamentoPercentual: 30, distanciaKm: 96, distanciaEstimada: true,
    descricaoCarga: 'Mudança de quitinete: cama, geladeira e 10 caixas', pesoKg: 650, dataColeta: data(0), nomeDestinatario: 'Paula Andrade',
    telefoneDestinatario: '11988776655', prazoEntrega: data(0), criadoEm: iso(-3), aceitoEm: iso(-2.5),
    motorista: { id: M2, nome: 'Marcos Vinícius Rocha', tipoVeiculo: 'CAMINHAO', placa: 'TRE3Q44' }, veiculo: resumoVeiculo('v6') }),
  freteCliente({ id: 'f17', coleta: vergueiro, entrega: cambui, status: 'PAGO', categoriaVeiculo: 'UTILITARIO', tipoCarga: 'MOVEIS',
    valor: 260, valorTotal: 260, valorAcordado: 260, adiantamentoPercentual: 30, distanciaKm: 90, distanciaEstimada: true,
    descricaoCarga: 'Geladeira duplex', pesoKg: 150, dataColeta: data(-14), nomeDestinatario: 'Paula Andrade', telefoneDestinatario: '19988776655',
    criadoEm: iso(-16), aceitoEm: iso(-15.5), concluidoEm: iso(-14), pagoEm: iso(-13),
    motorista: { id: M3, nome: 'Ana Paula Siqueira', tipoVeiculo: 'VAN', placa: 'MUD5A12' }, veiculo: resumoVeiculo('v5') }),
  freteCliente({ id: 'f18', coleta: anhangabau, entrega: cambui, status: 'CANCELADO', categoriaVeiculo: 'CAMINHAO', tipoCarga: 'OBRA',
    valor: 540, valorTotal: 540, distanciaKm: 44, distanciaEstimada: true, descricaoCarga: 'Tijolos e 20 sacos de cimento', pesoKg: 1500,
    dataColeta: data(-8), nomeDestinatario: 'Paula Andrade', telefoneDestinatario: '19988776655', criadoEm: iso(-9),
    concluidoEm: iso(-8.8), motivoCancelamento: 'Vou mudar a data' }),
  // Perto da base e de bitrem: o motorista de exemplo vê o frete apagado, com o motivo.
  frete({ id: 'f19', coleta: campinas, entrega: santos, empresa: empresas[E3], valor: 3400, valorTotal: 3400, distanciaKm: 170,
    descricaoCarga: 'Farelo de soja', especieCarga: 'Granel', tipoCargaAntt: 'GRANEL_SOLIDO', pesoKg: 36000, dataColeta: data(2),
    veiculosAceitos: ['BITREM', 'RODOTREM'], carroceriasAceitas: ['GRANELEIRO'], exigeRastreador: false,
    preco: { coeficientesDeExemplo: true, eixosConsiderados: 7, pisoMinimo: 2980, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: null } }),
  // Fretes que o motorista de exemplo já terminou, de outro contratante: enchem a aba Concluídos e o extrato
  // (um pago há poucos dias, um pago no mês passado e um cancelado depois de fechado). São todos da Rota
  // Norte, que já tem fretes concluídos no perfil; a Grãos do Cerrado continua sendo a empresa sem histórico.
  frete({ id: 'f20', coleta: limeira, entrega: santos, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 3200, valorTotal: 3200, valorAcordado: 3200, adiantamentoPercentual: 40,
    distanciaKm: 230, status: 'PAGO', descricaoCarga: 'Fardos de algodão', especieCarga: 'Fardos', exigeRastreador: false,
    motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' }, veiculo: resumoVeiculo('v1'),
    criadoEm: iso(-9), aceitoEm: iso(-8.5), concluidoEm: iso(-6), pagoEm: iso(-5), dataColeta: data(-7),
    preco: { ...exemplo, pisoMinimo: 2240, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 12.8 } }),
  frete({ id: 'f21', coleta: sorocaba, entrega: curitiba, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 4100, valorTotal: 4100, valorAcordado: 4100,
    adiantamentoPercentual: 30, distanciaKm: 420, status: 'PAGO', descricaoCarga: 'Peças de reposição em caixas', especieCarga: 'Caixas', exigeRastreador: false,
    motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' }, veiculo: resumoVeiculo('v1'),
    criadoEm: iso(-45), aceitoEm: iso(-44), concluidoEm: iso(-41), pagoEm: iso(-40), dataColeta: data(-42),
    preco: { ...exemplo, pisoMinimo: 3890, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 9.9 } }),
  frete({ id: 'f22', coleta: jundiai, entrega: bh, empresa: empresas[E2], publicadoPorAgenciador: true, valor: 6800, valorTotal: 6800, valorAcordado: 6800,
    adiantamentoPercentual: 30, distanciaKm: 580, status: 'CANCELADO', descricaoCarga: 'Bobinas de aço', especieCarga: 'Bobinas', exigeRastreador: false,
    motorista: { id: M1, nome: 'João Batista Ferreira', tipoVeiculo: 'CAMINHAO', placa: 'ABC1D23' }, veiculo: resumoVeiculo('v1'),
    criadoEm: iso(-20), aceitoEm: iso(-19), concluidoEm: iso(-18), dataColeta: data(-17), motivoCancelamento: 'A carga não ficou pronta na data',
    preco: { ...exemplo, pisoMinimo: 5310, abaixoDoPiso: false, acimaDaMedia: false, mediaRotaPorKm: 11.6 } }),
]

/** Distância da base do motorista demo (Campinas) até a coleta de cada frete aberto. */
export const distanciaDaBase: Record<string, number> = { f1: 6, f3: 1290, f4: 46, f5: 22, f10: 38, f12: 4, f15: 12, f19: 18 }

export const propostas: Proposta[] = [
  proposta('p1', 'f1', M1, 'v1', 4850, 40, -0.5),
  proposta('p2', 'f1', M2, 'v3', 4600, 30, -0.3, 'Posso carregar amanhã cedo.'),
  proposta('p3', 'f1', M3, 'v4', 4390, 50, -0.1),
  { ...proposta('p4', 'f2', M1, 'v1', 5100, 40, -2.2), status: 'ACEITA', respondidaEm: iso(-2) },
  { ...proposta('p5', 'f6', M1, 'v1', 2900, 50, -0.4), status: 'ACEITA', respondidaEm: iso(-0.2) },
  { ...proposta('p6', 'f8', M1, 'v1', 2300, 40, -2.6), status: 'ACEITA', respondidaEm: iso(-2.5) },
  proposta('p7', 'f12', M3, 'v5', 850, 30, -0.4, 'Levo um ajudante para carregar. A geladeira vai em pé.'),
  proposta('p8', 'f12', M2, 'v6', 980, 0, -0.2),
  { ...proposta('p9', 'f13', M2, 'v6', 750, 30, -1.5), status: 'ACEITA', respondidaEm: iso(-0.1) },
  { ...proposta('p10', 'f14', M3, 'v5', 380, 30, -4.8), status: 'ACEITA', respondidaEm: iso(-4.5) },
  { ...proposta('p11', 'f20', M1, 'v1', 3200, 40, -8.8), status: 'ACEITA', respondidaEm: iso(-8.5) },
  { ...proposta('p12', 'f21', M1, 'v1', 4100, 30, -44.5), status: 'ACEITA', respondidaEm: iso(-44) },
  { ...proposta('p13', 'f22', M1, 'v1', 6800, 30, -19.5), status: 'ACEITA', respondidaEm: iso(-19) },
]

export function proposta(id: string, freteId: string, motoristaId: string, veiculoId: string, valor: number, adiant: number, quando: number, obs: string | null = null): Proposta {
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
  { ...pagamento('f14', 380, 30, 'ADIANTAMENTO_LIBERADO'), pagoEm: iso(-4.4), adiantamentoLiberadoEm: iso(-1), saldoLiberavelApos: iso(0.7) },
  { ...pagamento('f16', 680, 30, 'ADIANTAMENTO_LIBERADO'), pagoEm: iso(-2.4), adiantamentoLiberadoEm: iso(-0.1) },
  { ...pagamento('f17', 260, 30, 'LIBERADO'), pagoEm: iso(-15.4), adiantamentoLiberadoEm: iso(-14.5), saldoLiberadoEm: iso(-13) },
  { ...pagamento('f20', 3200, 40, 'LIBERADO'), pagoEm: iso(-8.4), adiantamentoLiberadoEm: iso(-7), saldoLiberadoEm: iso(-5) },
  { ...pagamento('f21', 4100, 30, 'LIBERADO'), pagoEm: iso(-43.9), adiantamentoLiberadoEm: iso(-42), saldoLiberadoEm: iso(-40) },
  // Cancelado antes da saída: o Pix voltou para a empresa e nada foi para o motorista.
  { ...pagamento('f22', 6800, 30, 'ESTORNADO'), pagoEm: iso(-18.8), estornadoEm: iso(-18) },
]

export function pagamento(freteId: string, total: number, adiant: number, status: Pagamento['status']): Pagamento {
  const adiantamento = Math.round(total * adiant) / 100
  return {
    id: `pg-${freteId}`, freteId, status, valorTotal: total, valorAdiantamento: adiantamento, valorSaldo: total - adiantamento,
    gateway: 'FAKE', cobrancaId: `cob_${freteId}`, pixCopiaECola: null, pixQrCodeBase64: null, vencimento: iso(1),
    pagoEm: status === 'PENDENTE' ? null : iso(-1.5), adiantamentoLiberadoEm: ['ADIANTAMENTO_LIBERADO', 'LIBERADO'].includes(status) ? iso(-1) : null,
    saldoLiberavelApos: null, saldoBloqueado: false, saldoLiberadoEm: status === 'LIBERADO' ? iso(-7) : null, estornadoEm: null,
  }
}

export const eventos: Record<string, EventoFrete[]> = {
  f1: [ev(null, 'PUBLICADO', 'EMPRESA', -1), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -0.5)],
  f2: [ev(null, 'PUBLICADO', 'EMPRESA', -3), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -2.2), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -2), ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -1, 'Saída da coleta às 6h10.')],
  f6: [ev(null, 'PUBLICADO', 'EMPRESA', -1), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -0.4), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -0.2)],
  f7: [ev(null, 'PUBLICADO', 'EMPRESA', -12), ev('PUBLICADO', 'ACEITO', 'EMPRESA', -11), ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -10), ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -8), ev('ENTREGUE', 'PAGO', null, -7)],
  f12: [ev(null, 'PUBLICADO', 'CLIENTE', -0.6), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -0.4)],
  f13: [ev(null, 'PUBLICADO', 'CLIENTE', -2), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -1.5), ev('PROPOSTA_ENVIADA', 'ACEITO', 'CLIENTE', -0.1)],
  f14: [ev(null, 'PUBLICADO', 'CLIENTE', -5), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -4.8), ev('PROPOSTA_ENVIADA', 'ACEITO', 'CLIENTE', -4.5),
    ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -1), ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -0.3, 'Canhoto digital: recebido por Lúcia Andrade.')],
  f15: [ev(null, 'PUBLICADO', 'CLIENTE', -0.05)],
  f16: [ev(null, 'PUBLICADO', 'CLIENTE', -3), ev('PUBLICADO', 'ACEITO', 'MOTORISTA', -2.5), ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -0.1, 'Saída da coleta às 8h.')],
  f17: [ev(null, 'PUBLICADO', 'CLIENTE', -16), ev('PUBLICADO', 'ACEITO', 'MOTORISTA', -15.5), ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -14.2),
    ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -14, 'Canhoto digital: recebido por Paula Andrade.'), ev('ENTREGUE', 'PAGO', null, -13)],
  f18: [ev(null, 'PUBLICADO', 'CLIENTE', -9), ev('PUBLICADO', 'CANCELADO', 'CLIENTE', -8.8, 'Vou mudar a data')],
  f19: [ev(null, 'PUBLICADO', 'EMPRESA', -0.4)],
  f20: [ev(null, 'PUBLICADO', 'EMPRESA', -9), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -8.8), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -8.5),
    ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -7), ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -6, 'Canhoto digital: recebido por Sérgio Nunes.'), ev('ENTREGUE', 'PAGO', null, -5)],
  f21: [ev(null, 'PUBLICADO', 'EMPRESA', -45), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -44.5), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -44),
    ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -42), ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -41, 'Canhoto digital: recebido por Débora Lins.'), ev('ENTREGUE', 'PAGO', null, -40)],
  f22: [ev(null, 'PUBLICADO', 'EMPRESA', -20), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -19.5), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -19),
    ev('ACEITO', 'CANCELADO', 'EMPRESA', -18, 'A carga não ficou pronta na data')],
  f8: [ev(null, 'PUBLICADO', 'EMPRESA', -3), ev('PUBLICADO', 'PROPOSTA_ENVIADA', 'MOTORISTA', -2.6), ev('PROPOSTA_ENVIADA', 'ACEITO', 'EMPRESA', -2.5),
    ev('ACEITO', 'EM_TRANSITO', 'MOTORISTA', -1), ev('EM_TRANSITO', 'ENTREGUE', 'MOTORISTA', -0.2, 'Canhoto digital: recebido por Carlos Mendes.')],
}
export function ev(de: StatusFrete | null, para: StatusFrete, papel: EventoFrete['autorPapel'], quando: number, observacao: string | null = null): EventoFrete {
  return { de, para, autorId: null, autorPapel: papel, observacao, ocorridoEm: iso(quando) }
}

export function registrar(id: string, de: StatusFrete, para: StatusFrete, papel: EventoFrete['autorPapel']) {
  ;(eventos[id] ??= []).push(ev(de, para, papel, 0))
}

// Espelho dos DTOs da API Spring (pacotes */application/dto). Valores BigDecimal chegam como number no JSON.

export type Papel = 'CLIENTE' | 'EMPRESA' | 'MOTORISTA' | 'ADMIN'

export type StatusFrete =
  | 'PUBLICADO'
  | 'PROPOSTA_ENVIADA'
  | 'ACEITO'
  | 'EM_TRANSITO'
  | 'ENTREGUE'
  | 'PAGO'
  | 'CANCELADO'

export type StatusPagamento = 'PENDENTE' | 'RETIDO' | 'ADIANTAMENTO_LIBERADO' | 'LIBERADO' | 'ESTORNADO'
export type StatusProposta = 'ENVIADA' | 'ACEITA' | 'RECUSADA' | 'RETIRADA'
export type TipoEmpresa = 'EMBARCADOR' | 'AGENCIADOR'

/** Quem está logado: o que as telas precisam saber da sessão. */
export interface Conta {
  usuarioId: string
  papel: Papel
  empresaId: string | null
}

/** Resposta do login e da renovação. O refresh token não aparece: vem num cookie que o JavaScript não lê. */
export interface Tokens extends Conta {
  accessToken: string
  tokenType: string
  expiresIn: number
}

/**
 * Para quem não participa do frete (o motorista que ainda está olhando) a API manda só bairro, cidade e
 * UF: CEP, rua, número, coordenadas e o endereço completo vêm nulos.
 */
export interface Endereco {
  cep: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string
  uf: string
  pontoReferencia: string | null
  enderecoCompleto: string | null
  latitude: number | null
  longitude: number | null
  /** Quantos km o ponto pode estar longe do endereço de verdade: 0 quando o mapa achou o número. */
  margemKm?: number | null
}

/** Utilitário, van ou caminhão. Os dados de caminhão (tipo, carroceria, eixos) só o frete de empresa exige. */
export interface VeiculoResumo {
  id: string
  placa: string
  categoria: CategoriaVeiculo
  modelo: string | null
  tipo: string | null
  carroceria: string | null
  numeroEixos: number | null
  rastreador: boolean
}

export interface Preco {
  pisoMinimo: number | null
  eixosConsiderados: number | null
  coeficientesDeExemplo: boolean | null
  abaixoDoPiso: boolean
  acimaDaMedia: boolean
  mediaRotaPorKm: number | null
}

export interface Frete {
  id: string
  status: StatusFrete
  statusDescricao: string
  cliente: { id: string; nome: string } | null
  empresa: { id: string; razaoSocial: string; nomeFantasia: string | null; tipo: TipoEmpresa } | null
  motorista: { id: string; nome: string; tipoVeiculo: string | null; placa: string | null } | null
  veiculo: VeiculoResumo | null
  coleta: Endereco
  entrega: Endereco
  nomeDestinatario: string | null
  telefoneDestinatario: string | null
  descricaoCarga: string | null
  especieCarga: string | null
  tipoCargaAntt: string | null
  /** Frete de pessoa física: o menor veículo que leva a carga e o que vai. Nulos no frete de empresa. */
  categoriaVeiculo: CategoriaVeiculo | null
  tipoCarga: TipoCarga | null
  pesoKg: number | null
  valor: number | null
  valorACombinar: boolean
  adicionalFeriado: number | null
  valorTotal: number | null
  veiculosAceitos: string[]
  carroceriasAceitas: string[]
  exigeRastreador: boolean
  complemento: boolean
  /** O contratante pediu a selfie do motorista na saída da carga. */
  exigirRostoNaSaida: boolean
  publicadoPorAgenciador: boolean
  dataColeta: string
  feriado: boolean
  nomeFeriado: string | null
  domingo: boolean
  distanciaKm: number | null
  distanciaEstimada: boolean | null
  /** Quanto sai na partida para quem aceita o anúncio, em %. Quem negocia combina o seu na proposta. */
  adiantamentoAnunciado: number
  /** A taxa do Fretaí, em %, que quem contrata paga por cima do valor. É a do dia em que o frete foi publicado. */
  taxaPercentual: number | null
  valorAcordado: number | null
  adiantamentoPercentual: number | null
  prazoEntrega: string | null
  preco: Preco | null
  motivoCancelamento: string | null
  criadoEm: string
  aceitoEm: string | null
  concluidoEm: string | null
  pagoEm: string | null
  /** Só para quem participa, e só depois de o motorista marcar uma chegada. */
  estadia?: Estadia | null
}

/** Uma parada da estadia. Sem saída, o motorista ainda está lá: minutos e valor contam até agora. */
export interface ParadaEstadia {
  chegada: string
  saida: string | null
  minutos: number
  horasCobradas: number
  valor: number | null
}

/** Lei 11.442/2007, art. 11: horas livres, depois R$ por tonelada de capacidade por hora ou fração. */
export interface Estadia {
  coleta: ParadaEstadia | null
  entrega: ParadaEstadia | null
  capacidadeKg: number | null
  /** VEICULO: a capacidade cadastrada; CATEGORIA: o teto do tamanho; PESO_DA_CARGA: caminhão sem capacidade. */
  baseCapacidade: 'VEICULO' | 'CATEGORIA' | 'PESO_DA_CARGA' | null
  valorToneladaHora: number | null
  franquiaHoras: number | null
  total: number | null
  /** O que quem contratou deve, fechado na entrega ou quando ele cancela com o motorista já parado. Nulo antes disso. */
  aPagar: number | null
}

/** O Pix da estadia, separado do Pix do frete. RETIDO: pago, a caminho do motorista. LIBERADO: já com ele. */
export interface CobrancaEstadia {
  id: string
  freteId: string
  status: 'PENDENTE' | 'RETIDO' | 'LIBERADO'
  valor: number
  cobrancaId: string | null
  /** O código e o QR Code só vêm enquanto falta pagar. */
  pixCopiaECola: string | null
  pixQrCodeBase64: string | null
  vencimento: string | null
  pagoEm: string | null
  repassadoEm: string | null
}

export interface FreteEncontrado {
  distanciaOrigemKm: number
  frete: Frete
}

export interface Proposta {
  id: string
  freteId: string
  motorista: { id: string; nome: string }
  veiculo: VeiculoResumo | null
  autorPapel: Papel
  valor: number
  adiantamentoPercentual: number
  valorAdiantamento: number
  prazoEntrega: string | null
  observacao: string | null
  status: StatusProposta
  criadaEm: string
  respondidaEm: string | null
}

export interface Pagamento {
  id: string
  freteId: string
  status: StatusPagamento
  /** O frete: é todo do motorista, a não ser o que uma contestação devolver. */
  valorTotal: number
  taxa: number
  /** O que o Pix cobra: o frete mais a taxa do Fretaí. */
  valorCobrado: number
  valorAdiantamento: number
  /** O que ainda vai (ou foi) para o motorista: diminui se uma contestação procedente dividir o saldo. */
  valorSaldo: number
  /** A parte do saldo que volta para quem pagou. Total = adiantamento + saldo + devolução; se o frete volta inteiro, a
   *  devolução vem com a taxa. */
  valorDevolucao: number
  gateway: string
  cobrancaId: string | null
  pixCopiaECola: string | null
  pixQrCodeBase64: string | null
  vencimento: string | null
  pagoEm: string | null
  adiantamentoLiberadoEm: string | null
  saldoLiberavelApos: string | null
  saldoBloqueado: boolean
  saldoLiberadoEm: string | null
  devolvidoEm: string | null
  estornadoEm: string | null
}

export interface EventoFrete {
  de: StatusFrete | null
  para: StatusFrete
  autorId: string | null
  autorPapel: Papel | null
  observacao: string | null
  ocorridoEm: string
}

export interface PerfilEmpresa {
  id: string
  razaoSocial: string
  nomeFantasia: string | null
  tipo: TipoEmpresa
  naPlataformaDesde: string
  mediaNotas: number | null
  quantidadeAvaliacoes: number
  fretesPublicados: number
  fretesConcluidos: number
  percentualSaldosPagosEmDia: number | null
  cobrancasConsideradas: number
}

export interface PerfilMotorista {
  id: string
  nome: string
  naPlataformaDesde: string
  mediaNotas: number | null
  quantidadeAvaliacoes: number
  fretesConcluidos: number
  documentosVerificados: string[]
  /** Selfie do cadastro conferida com a CNH por um administrador. */
  rostoConferido: boolean
  rostoConferidoEm: string | null
  /** Checklist da ANTT completo: pode fechar frete de empresa. */
  habilitadoAntt: boolean
}

export interface Veiculo extends VeiculoResumo {
  motoristaId: string
  rntrc: string | null
  /** Em kg, como no CRLV: a estadia conta por ela. */
  capacidadeKg?: number | null
  criadoEm: string
}

/** Foto que o cliente manda com o pedido (até 5). A url é assinada e expira. */
export interface FotoCarga {
  id: string
  url: string
}

/** GET /api/auth/eu: quem está logado, com o nome e o e-mail que o menu da conta mostra. */
export interface Eu {
  id: string
  papel: Papel
  empresaId: string | null
  nome: string
  email: string
  /** Falso na conta que só entra pelo Google: ela confirma com ele o que a outra confirma com a senha. */
  temSenha: boolean
  /** Falso até a pessoa abrir o link do cadastro. */
  emailConfirmado: boolean
}

/** GET /api/fretes/{id}/contato: o outro lado do frete, para o WhatsApp. Só depois do aceite. */
export interface Contato {
  nome: string
  telefone: string
}

export interface Pagina<T> {
  content: T[]
  page: { size: number; number: number; totalElements: number; totalPages: number }
}

/** Corpo de erro da API (ProblemDetail): title, detail, status e, em validação, erros por campo. */
export interface Problema {
  title: string
  detail: string
  status: number
  erros?: Record<string, string>
  /** No erro 500: o código para o suporte achar o log. */
  requestId?: string
  /** CADASTRO_NECESSARIO: entrou com Google, mas ainda não tem conta. Vem com o e-mail e o nome do Google. */
  codigo?: string
  email?: string
  nome?: string | null
}

/** Tamanho do veículo, do menor para o maior (enum CategoriaVeiculo da API). Carro e moto não fazem frete. */
export type CategoriaVeiculo = 'UTILITARIO' | 'VAN' | 'CAMINHAO'

/** O que a pessoa física vai levar (enum TipoCarga da API). */
export type TipoCarga = 'MUDANCA' | 'MOVEIS' | 'CAIXAS' | 'OBRA' | 'OUTRO'

export interface CadastroCliente {
  cpf: string
  nome: string
  email: string
  senha?: string
  telefone: string
  credencialGoogle?: string
}

export interface CadastroMotorista {
  cpf: string
  nome: string
  email: string
  senha?: string
  telefone: string
  tipoVeiculo: CategoriaVeiculo
  placa: string
  credencialGoogle?: string
}

export interface CadastroEmpresa {
  cnpj: string
  tipo: TipoEmpresa
  telefone: string
  nomeFantasia?: string
  responsavel: { cpf: string; nome: string; email: string; senha?: string; telefone: string; credencialGoogle?: string }
}

/** Consulta à Receita (GET /api/empresas/{cnpj}): o cadastro mostra a razão social antes de enviar. */
export interface DadosCnpj {
  cnpj: string
  razaoSocial: string
  nomeFantasia: string | null
  situacaoCadastral: string
}

/** Corpo de POST /api/fretes/empresa/{empresaId} (PublicarFreteRequest). A API resolve cidade e coordenadas pelo CEP. */
/** Frete pontual de cliente pessoa física (SolicitarFreteRequest): sem tipo de caminhão nem carga ANTT. */
export interface SolicitarFrete {
  clienteId: string
  coleta: EnderecoPedido
  entrega: EnderecoPedido
  nomeDestinatario: string
  telefoneDestinatario: string
  descricaoCarga: string
  pesoKg: number
  valor: number
  dataColeta: string
  categoriaVeiculo: CategoriaVeiculo
  tipoCarga: TipoCarga
  exigirRostoNaSaida: boolean
}

/** GET /api/enderecos/cep/{cep}: o que o pedido mostra logo depois do CEP ("bairro, cidade"). */
export interface ConsultaCep {
  cep: string
  logradouro: string | null
  bairro: string | null
  cidade: string
  uf: string
}

export interface EnderecoPedido {
  cep: string
  numero: string | null
  complemento: string | null
  pontoReferencia: string | null
}

export interface PublicarFrete {
  coleta: EnderecoPedido
  entrega: EnderecoPedido
  descricaoCarga: string
  especieCarga: string
  tipoCargaAntt: string
  pesoKg: number
  /** null quando valorACombinar: um dos dois, nunca ambos. */
  valor: number | null
  valorACombinar: boolean
  adiantamentoPercentual: number
  dataColeta: string
  veiculosAceitos: string[]
  carroceriasAceitas: string[]
  exigeRastreador: boolean
  complemento: boolean
  exigirRostoNaSaida: boolean
}

/** GET /api/calendario/verificacao?data=AAAA-MM-DD */
export interface VerificacaoData {
  data: string
  feriado: boolean
  nomeFeriado: string | null
  /** Quanto o dia soma ao valor do frete, em %; null fora de feriado. */
  adicionalPercentual: number | null
  domingo: boolean
  diaUtil: boolean
}

export type ResolucaoCanhoto = 'ENTREGA_CONFIRMADA' | 'CONTESTACAO_PROCEDENTE'

/** Canhoto digital. fotoUrl e assinaturaUrl são links temporários: vencem em minutos. */
export interface Canhoto {
  id: string
  freteId: string
  nomeRecebedor: string
  latitude: number
  longitude: number
  distanciaDestinoKm: number | null
  /** false quando o mapa não achou o número do endereço de entrega para comparar com o GPS. */
  localConferido: boolean
  registradoEm: string
  contestacaoAte: string
  contestado: boolean
  motivoContestacao: string | null
  resolucao: ResolucaoCanhoto | null
  fotoUrl: string | null
  assinaturaUrl: string | null
}

export interface Avaliacao {
  id: string
  freteId: string
  /** Quem avaliou: o motorista ou quem contratou. */
  lado: 'CONTRATANTE' | 'MOTORISTA'
  avaliadoTipo: 'EMPRESA' | 'CLIENTE' | 'MOTORISTA'
  avaliadoId: string
  nota: number
  comentario: string | null
  criadaEm: string
}

/** GET e PUT /api/clientes/{id}: o cadastro do cliente pessoa física, que só ele abre. O CPF não volta; o telefone vem só com dígitos. */
export interface Cliente {
  id: string
  nome: string
  email: string
  telefone: string
  criadoEm: string
}

/** GET /api/motoristas/{id}. A chave Pix em si não volta: só se existe. */
export interface Motorista {
  id: string
  nome: string
  email: string
  telefone: string
  tipoVeiculo: CategoriaVeiculo
  placa: string
  aceitaFeriado: boolean
  temChavePix: boolean
  /** A conta entra com senha? Diz como confirmar a troca da chave Pix: a senha, ou o Google. */
  temSenha: boolean
  criadoEm: string
  /** Categoria no RNTRC e jeito de receber: nulos até o motorista declarar (habilitação ANTT). */
  categoriaAntt: CategoriaAntt | null
  enquadramentoFiscal: EnquadramentoFiscal | null
  /** Onde costuma pegar carga e até que distância: a busca abre aqui. Nulos até ele escolher no Perfil. */
  baseCep: string | null
  raioInteresseKm: number | null
}

export type CategoriaAntt = 'TAC' | 'ETC' | 'CTC'
export type EnquadramentoFiscal = 'AUTONOMO_PF' | 'MEI_CAMINHONEIRO' | 'EMPRESA'

/** POST /api/motoristas/{id}/comprovantes-renda: o comprovante inteiro, para imprimir. Datas AAAA-MM-DD; mês AAAA-MM. */
export interface ComprovanteRenda {
  codigo: string
  nome: string
  cpf: string
  periodoInicio: string
  periodoFim: string
  total: number
  /** Total dividido por todos os meses do período, inclusive os sem frete. */
  mediaMensal: number
  fretes: number
  meses: { mes: string; total: number; fretes: number }[]
  linhas: { data: string; freteId: string; rota: string; parcela: 'Adiantamento' | 'Saldo' | 'Estadia'; valor: number }[]
  emitidoEm: string
}

/** GET /api/comprovantes-renda/{codigo}, sem login: só o resumo, com o CPF mascarado. */
export interface VerificacaoComprovante {
  codigo: string
  nome: string
  cpfMascarado: string
  periodoInicio: string
  periodoFim: string
  total: number
  fretes: number
  emitidoEm: string
}

export type TipoOcorrencia = 'QUEBRA' | 'ACIDENTE' | 'ROUBO' | 'DIVERGENCIA_NA_ENTREGA' | 'OUTRO'

/** Problema na estrada. O contato (nomes e telefones) só vem na fila do suporte. */
export interface Ocorrencia {
  id: string
  freteId: string
  tipo: TipoOcorrencia
  rotulo: string
  descricao: string
  abertaPor: Papel
  abertaEm: string
  latitude: number | null
  longitude: number | null
  resolvidaEm: string | null
  resolucao: string | null
  contato: { coleta: string; entrega: string; motorista: string | null; telefoneMotorista: string | null; contratante: string | null; telefoneContratante: string | null } | null
}

/** GET /api/admin/liquidez: se os fretes estão fechando, onde e em quanto tempo, e quais estão parados. */
export interface Liquidez {
  de: string
  ate: string
  publicados: number
  aceitos: number
  canceladosSemAceite: number
  /** De 0 a 1; nula sem frete no período. */
  taxaAceite: number | null
  minutosAteAceiteMediana: number | null
  minutosAteAceiteP90: number | null
  porPraca: { cidade: string; uf: string; publicados: number; aceitos: number; taxaAceite: number | null }[]
  travados: { freteId: string; status: StatusFrete; motivo: string; coleta: string; entrega: string; desde: string | null; prazoEntrega: string | null }[]
}

/** O checklist de GET /api/motoristas/{id}/habilitacao. Frete de empresa só fecha com tudo atendido. */
export interface Habilitacao {
  habilitado: boolean
  requisitos: { codigo: string; rotulo: string; atendido: boolean }[]
}

/**
 * Cadastro e edição de veículo (VeiculoRequest). Tipo, modelo e placa bastam para frete de pessoa física;
 * os dados de caminhão completam o veículo para frete de empresa. Na edição a API ignora a placa.
 */
export interface NovoVeiculo {
  placa: string
  categoria: CategoriaVeiculo
  modelo?: string | null
  rntrc?: string | null
  tipo?: string | null
  carroceria?: string | null
  numeroEixos?: number | null
  rastreador: boolean
  capacidadeKg?: number | null
}

/** POST /api/calculadora/frete: "esse frete paga a viagem?". Tipo de carga e eixos trazem o piso ANTT. */
export interface PedidoCalculo {
  distanciaKm: number
  consumoKmPorLitro: number
  precoDieselLitro: number
  pedagio: number | null
  outrosCustos: number | null
  tipoCargaAntt: string | null
  numeroEixos: number | null
  valorOferecido: number | null
}

export interface ResultadoCalculo {
  custo: { distanciaKm: number; litros: number; combustivel: number; pedagio: number; outros: number; total: number }
  piso: { valor: number; tipoCarga: string; numeroEixos: number; distanciaKm: number; fonte: string; coeficientesDeExemplo: boolean } | null
  valorOferecido: number | null
  /** Valor oferecido menos o custo da viagem; null sem valor oferecido. */
  margem: number | null
  abaixoDoPiso: boolean
}

/** Metadados de um documento do motorista. O arquivo só abre por POST /api/documentos/{id}/link, que registra o acesso. */
export type TipoDocumento = 'CNH' | 'CRLV' | 'RNTRC' | 'APOLICE_RCTRC' | 'APOLICE_RCDC' | 'APOLICE_RCV' | 'COMPROVANTE'

export interface Documento {
  id: string
  motoristaId: string
  /** Nulo para documento do cofre do motorista: vale para todos os fretes. */
  freteId: string | null
  tipo: TipoDocumento
  contentType: string
  tamanhoBytes: number
  verificado: boolean
  verificadoEm: string | null
  /** Recusado pelo administrador: sai da fila, e o motorista lê o motivo e manda outro arquivo. */
  recusadoEm: string | null
  motivoRecusa: string | null
  criadoEm: string
  /** Validade conferida pelo admin (AAAA-MM-DD); nula antes da verificação e no comprovante. */
  validoAte: string | null
  /** Verificado e com a validade já passada: o motorista não negocia até mandar outro. */
  vencido: boolean
}

/** Link temporário: depois de expiraEm é preciso pedir outro. */
export interface LinkDocumento {
  url: string
  expiraEm: string
}

export interface AcessoDocumento {
  usuarioId: string
  papel: Papel
  origem: string | null
  acessadoEm: string
}

/** GET e PUT /api/empresas/{id}. O CNPJ é dado público; os dados do responsável não voltam. Telefone só com dígitos. */
export interface Empresa {
  id: string
  cnpj: string
  razaoSocial: string
  nomeFantasia: string | null
  tipo: TipoEmpresa
  telefone: string
  ativa: boolean
  criadoEm: string
  /** Só a aprovada publica; motivoRecusa vem com RECUSADA. */
  situacao: 'EM_ANALISE' | 'APROVADA' | 'RECUSADA'
  motivoRecusa: string | null
}

/** GET /api/empresas/pendentes: empresa nova na fila do admin, com quem fez o cadastro. */
export interface EmpresaPendente {
  id: string
  cnpj: string
  razaoSocial: string
  nomeFantasia: string | null
  tipo: TipoEmpresa
  telefone: string
  responsavel: { nome: string; cpfMascarado: string; email: string; telefone: string }
  naFilaDesde: string
}

/** GET /api/piso-antt e PUT /api/piso-antt/{tipoCarga}/{eixos}. Piso = distância × ccd + cc. */
export interface Coeficiente {
  tipoCarga: string
  numeroEixos: number
  /** Custo de deslocamento, em R$ por km. */
  ccd: number
  /** Custo de carga e descarga, em R$. */
  cc: number
  fonte: string
  /** true enquanto a fonte for "EXEMPLO": valores de desenvolvimento, não os da ANTT. */
  exemplo: boolean
  atualizadoEm: string
}

/** Um Pix que falhou três vezes seguidas e só sai se o admin mandar. A chave Pix não vem. */
export interface RepasseParado {
  id: string
  freteId: string
  coleta: string
  entrega: string
  /** O motorista; na devolução, quem contratou o frete. */
  destinatario: string
  telefone: string | null
  parcela: 'ADIANTAMENTO' | 'SALDO' | 'DEVOLUCAO' | 'ESTADIA'
  valor: number
  tentativas: number
  /** O que o provedor de pagamento disse na última falha. */
  motivo: string | null
  ultimaTentativaEm: string
  /** A chave do motorista hoje é outra, diferente da que falhou. */
  chaveTrocada: boolean
}

/** Como ficou o Pix reenviado. EM_ENVIO: o provedor não respondeu, e a API tenta de novo sozinha. */
export interface Reenvio {
  status: 'EM_ENVIO' | 'ENVIADO' | 'CONCLUIDO' | 'FALHOU'
  motivo: string | null
}

/** Cadastro facial do motorista (NENHUMA = ainda não enviou). */
export type StatusIdentidade = 'NENHUMA' | 'APROVADA' | 'EM_REVISAO' | 'RECUSADA'

export interface SituacaoIdentidade {
  status: StatusIdentidade
  motivoRecusa: string | null
  enviadaEm: string | null
  decididaEm: string | null
}

/** Resultado de uma selfie da saída. falhaTecnica: o serviço de rosto não respondeu (conta como tentativa). */
export interface ConferenciaSaida {
  aprovada: boolean
  falhaTecnica: boolean
  tentativasRestantes: number
}

/** Como está a selfie da saída de um frete, para o motorista e para o contratante. */
export interface SituacaoSaida {
  exigida: boolean
  conferida: boolean
  /** Alguma selfie não bateu: o contratante pode liberar a saída na mão. */
  falhou: boolean
  tentativasRestantes: number
}

/** Cadastro facial na fila do admin. Nome e CPF são os da conta. similaridade nula: não achamos rosto na foto da CNH. */
export interface IdentidadePendente {
  id: string
  motoristaId: string
  nomeMotorista: string
  cpfMascarado: string
  /** A selfie bateu com a CNH e passou na prova de vida. Não diz de quem é a CNH. */
  rostoBateu: boolean
  similaridade: number | null
  confiancaVida: number
  enviadaEm: string
}

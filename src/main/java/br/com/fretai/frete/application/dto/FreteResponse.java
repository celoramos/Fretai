package br.com.fretai.frete.application.dto;

import br.com.fretai.empresa.domain.Empresa;
import br.com.fretai.empresa.domain.TipoEmpresa;
import br.com.fretai.endereco.domain.Coordenadas;
import br.com.fretai.frete.domain.EnderecoFrete;
import br.com.fretai.frete.domain.Estadia;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.frete.domain.TipoCarga;
import br.com.fretai.precificacao.domain.TipoCargaAntt;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.domain.CategoriaVeiculo;
import br.com.fretai.usuario.domain.Cliente;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.veiculo.domain.TipoCarroceria;
import br.com.fretai.veiculo.domain.TipoVeiculo;
import br.com.fretai.veiculo.domain.Veiculo;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Set;
import java.util.UUID;

/**
 * @param cliente contratante pessoa física (nulo nos fretes de empresa)
 * @param empresa contratante pessoa jurídica (nulo nos fretes de cliente)
 * @param veiculo caminhão escolhido no aceite (só nos fretes de empresa)
 * @param taxaPercentual taxa do Fretaí, que entra no Pix por cima do valor; nula para quem não participa do frete
 * @param valorAcordado valor da proposta aceita; é sobre ele que o pagamento é calculado
 */
public record FreteResponse(
        UUID id,
        StatusFrete status,
        String statusDescricao,
        Pessoa cliente,
        EmpresaResumo empresa,
        MotoristaResumo motorista,
        VeiculoResumo veiculo,
        EnderecoResponse coleta,
        EnderecoResponse entrega,
        String nomeDestinatario,
        String telefoneDestinatario,
        String descricaoCarga,
        String especieCarga,
        TipoCargaAntt tipoCargaAntt,
        CategoriaVeiculo categoriaVeiculo,
        TipoCarga tipoCarga,
        BigDecimal pesoKg,
        BigDecimal valor,
        boolean valorACombinar,
        BigDecimal adicionalFeriado,
        BigDecimal valorTotal,
        Set<TipoVeiculo> veiculosAceitos,
        Set<TipoCarroceria> carroceriasAceitas,
        boolean exigeRastreador,
        boolean complemento,
        boolean exigirRostoNaSaida,
        boolean publicadoPorAgenciador,
        LocalDate dataColeta,
        boolean feriado,
        String nomeFeriado,
        boolean domingo,
        BigDecimal distanciaKm,
        Boolean distanciaEstimada,
        BigDecimal adiantamentoAnunciado,
        BigDecimal taxaPercentual,
        BigDecimal valorAcordado,
        BigDecimal adiantamentoPercentual,
        LocalDate prazoEntrega,
        Preco preco,
        String motivoCancelamento,
        Instant criadoEm,
        Instant aceitoEm,
        Instant concluidoEm,
        Instant pagoEm,
        EstadiaResponse estadia) {

    public record Pessoa(UUID id, String nome) {

        /** Para quem não participa: "Juliana M.". O nome inteiro com o bairro acharia a pessoa. */
        static Pessoa publica(UUID id, String nome) {
            String[] partes = nome.trim().split("\\s+");
            return new Pessoa(id, partes.length == 1 ? partes[0]
                    : partes[0] + " " + partes[partes.length - 1].charAt(0) + ".");
        }
    }

    /**
     * Piso ANTT e alertas, calculados na publicação e refeitos no aceite.
     *
     * @param pisoMinimo            nulo sem tipo de carga ANTT, sem distância ou sem coeficiente cadastrado
     * @param coeficientesDeExemplo true = a tabela ainda não tem os números oficiais da ANTT
     * @param acimaDaMedia          possível golpe do "fretão": R$/km muito acima de fretes parecidos
     */
    public record Preco(BigDecimal pisoMinimo, Integer eixosConsiderados, Boolean coeficientesDeExemplo,
                        boolean abaixoDoPiso, boolean acimaDaMedia, BigDecimal mediaRotaPorKm) {
    }

    /**
     * Tempo parado na coleta e na entrega. Só para quem participa do frete.
     *
     * @param capacidadeKg nula quando não há capacidade nem peso: aí só o tempo aparece
     * @param total        nulo sem capacidade
     * @param aPagar       o que quem contratou deve, com a conta fechada na entrega ou no cancelamento; nulo antes
     */
    public record EstadiaResponse(ParadaResponse coleta, ParadaResponse entrega, BigDecimal capacidadeKg,
                                  Estadia.BaseCapacidade baseCapacidade, BigDecimal valorToneladaHora,
                                  Integer franquiaHoras, BigDecimal total, BigDecimal aPagar) {

        static EstadiaResponse de(Frete frete, Instant agora) {
            Estadia e = frete.getEstadia();
            ParadaResponse coleta = ParadaResponse.de(e.coleta(agora));
            ParadaResponse entrega = ParadaResponse.de(e.entrega(frete.getConcluidoEm(), agora));
            if (coleta == null && entrega == null) {
                return null;
            }
            return new EstadiaResponse(coleta, entrega, e.getCapacidadeKg(), e.getBase(), e.getValorToneladaHora(),
                    e.getFranquiaHoras(), e.total(frete.getConcluidoEm(), agora), e.getAPagar());
        }
    }

    /** @param saida nula enquanto o motorista ainda está parado; minutos e valor contam até agora */
    public record ParadaResponse(Instant chegada, Instant saida, long minutos, int horasCobradas, BigDecimal valor) {

        static ParadaResponse de(Estadia.Parada p) {
            return p == null ? null : new ParadaResponse(p.chegada(), p.saida(), p.minutos(), p.horasCobradas(), p.valor());
        }
    }

    public record EmpresaResumo(UUID id, String razaoSocial, String nomeFantasia, TipoEmpresa tipo) {
    }

    public record MotoristaResumo(UUID id, String nome, CategoriaVeiculo tipoVeiculo, String placa) {
    }

    public record VeiculoResumo(UUID id, String placa, CategoriaVeiculo categoria, String modelo, TipoVeiculo tipo,
                                TipoCarroceria carroceria, Integer numeroEixos, boolean rastreador) {
    }

    /** @param margemKm o quanto o ponto pode estar longe do endereço de verdade; nula sem coordenadas */
    public record EnderecoResponse(String cep, String logradouro, String numero, String complemento,
                                   String bairro, String cidade, String uf, String pontoReferencia,
                                   String enderecoCompleto, Double latitude, Double longitude,
                                   Double margemKm) {

        static EnderecoResponse de(EnderecoFrete e) {
            Coordenadas c = e.getCoordenadas().orElse(null);
            return new EnderecoResponse(e.getCep(), e.getLogradouro(), e.getNumero(), e.getComplemento(),
                    e.getBairro(), e.getCidade(), e.getUf(), e.getPontoReferencia(), e.getEnderecoCompleto(),
                    c == null ? null : c.latitude(), c == null ? null : c.longitude(),
                    c == null ? null : c.precisao().margemKm());
        }

        /** Para quem não participa do frete: o bairro e a cidade bastam para decidir; a porta, não. */
        static EnderecoResponse publico(EnderecoFrete e) {
            return new EnderecoResponse(null, null, null, null, e.getBairro(), e.getCidade(), e.getUf(), null, null,
                    null, null, null);
        }
    }

    /** Tudo: para quem já participa do frete, ou quando quem chama acabou de agir sobre ele. */
    public static FreteResponse de(Frete frete) {
        return montar(frete, true);
    }

    /**
     * Completo para o administrador, para quem contrata e para o motorista do frete. Para os outros (o
     * motorista que ainda está olhando), sem endereço completo, coordenadas e quem recebe.
     */
    public static FreteResponse de(Frete frete, UsuarioLogado quem) {
        return montar(frete, quem.isAdmin() || frete.ehContratante(quem) || frete.ehMotoristaDoFrete(quem));
    }

    /** Sem os dados privados: a vitrine da busca e dos fretes de volta. */
    public static FreteResponse publico(Frete frete) {
        return montar(frete, false);
    }

    private static Pessoa pessoa(Cliente cliente, boolean completo) {
        if (cliente == null) {
            return null;
        }
        return completo ? new Pessoa(cliente.getId(), cliente.getNome())
                : Pessoa.publica(cliente.getId(), cliente.getNome());
    }

    private static FreteResponse montar(Frete frete, boolean completo) {
        Motorista m = frete.getMotorista();
        Empresa e = frete.getEmpresa();
        Veiculo v = frete.getVeiculo();
        return new FreteResponse(
                frete.getId(),
                frete.getStatus(),
                frete.getStatus().getDescricao(),
                pessoa(frete.getCliente(), completo),
                e == null ? null : new EmpresaResumo(e.getId(), e.getRazaoSocial(), e.getNomeFantasia(), e.getTipo()),
                // Quem não participa não vê quem leva nem o que foi combinado: placa e nome do motorista diziam
                // quem está na estrada com que carga.
                m == null || !completo ? null : new MotoristaResumo(m.getId(), m.getNome(), m.getTipoVeiculo(), m.getPlaca()),
                v == null || !completo ? null : new VeiculoResumo(v.getId(), v.getPlaca(), v.getCategoria(), v.getModelo(),
                        v.getTipo(), v.getCarroceria(), v.getNumeroEixos(), v.isRastreador()),
                completo ? EnderecoResponse.de(frete.getPontoColeta()) : EnderecoResponse.publico(frete.getPontoColeta()),
                completo ? EnderecoResponse.de(frete.getPontoEntrega()) : EnderecoResponse.publico(frete.getPontoEntrega()),
                completo ? frete.getNomeDestinatario() : null,
                completo ? frete.getTelefoneDestinatario() : null,
                frete.getDescricaoCarga(),
                frete.getEspecieCarga(),
                frete.getTipoCargaAntt(),
                frete.getCategoriaVeiculo(),
                frete.getTipoCarga(),
                frete.getPesoKg(),
                frete.getValor(),
                frete.isValorACombinar(),
                frete.getAdicionalFeriado(),
                frete.getValorTotal(),
                Set.copyOf(frete.getVeiculosAceitos()),
                Set.copyOf(frete.getCarroceriasAceitas()),
                frete.isExigeRastreador(),
                frete.isComplemento(),
                frete.isExigirRostoNaSaida(),
                frete.isPublicadoPorAgenciador(),
                frete.getDataColeta(),
                frete.isFeriado(),
                frete.getNomeFeriado(),
                frete.isDomingo(),
                frete.getDistanciaKm(),
                frete.getDistanciaEstimada(),
                frete.getAdiantamentoAnunciado(),
                completo ? frete.getTaxaPercentual() : null,
                completo ? frete.getValorAcordado() : null,
                completo ? frete.getAdiantamentoPercentual() : null,
                completo ? frete.getPrazoEntrega() : null,
                new Preco(frete.getPisoMinimo(), frete.getPisoEixos(), frete.getPisoExemplo(),
                        frete.isAlertaAbaixoPiso(), frete.isAlertaAcimaMedia(), frete.getMediaRotaPorKm()),
                completo ? frete.getMotivoCancelamento() : null,
                frete.getCriadoEm(),
                frete.getAceitoEm(),
                frete.getConcluidoEm(),
                frete.getPagoEm(),
                completo ? EstadiaResponse.de(frete, Instant.now()) : null);
    }
}

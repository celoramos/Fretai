package br.com.fretai.frete.application;

import br.com.fretai.frete.domain.DocumentosDoMotorista;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.IdentidadeDoMotorista;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.MotoristaRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * O que a ANTT pede de quem transporta carga de terceiro por dinheiro: RNTRC ativo, categoria (TAC, ETC ou
 * CTC) e os seguros obrigatórios da Lei 14.599/2023 (RCTR-C, RC-DC e RC-V). Somam-se CNH e CRLV em dia,
 * o jeito de receber e o rosto conferido.
 *
 * <p>Frete de empresa (o da tabela ANTT) só fecha com tudo em dia. Carreto de pessoa física, em veículo
 * leve, segue só com as regras de antes (rosto e nenhum documento vencido): a exigência ali depende do
 * veículo e ainda passa pelo jurídico.
 */
@Component
public class HabilitacaoAntt {

    /** Um item do checklist. {@code codigo} é estável para o app; {@code rotulo}, para gente. */
    public record Requisito(String codigo, String rotulo, boolean atendido) {
    }

    public record Habilitacao(boolean habilitado, List<Requisito> requisitos) {

        public List<String> pendentes() {
            return requisitos.stream().filter(r -> !r.atendido()).map(Requisito::rotulo).toList();
        }
    }

    /** Na ordem em que o motorista costuma resolver: primeiro o que ele já tem na carteira. */
    private static final List<Requisito> DOCUMENTOS = List.of(
            new Requisito("CNH", "CNH em dia", false),
            new Requisito("CRLV", "CRLV em dia", false),
            new Requisito("RNTRC", "RNTRC ativo", false),
            new Requisito("APOLICE_RCTRC", "Seguro RCTR-C vigente", false),
            new Requisito("APOLICE_RCDC", "Seguro RC-DC vigente", false),
            new Requisito("APOLICE_RCV", "Seguro RC-V vigente", false));

    private final MotoristaRepository motoristaRepository;
    private final DocumentosDoMotorista documentos;
    private final IdentidadeDoMotorista identidade;
    private final boolean exigirEmFreteDeEmpresa;

    public HabilitacaoAntt(MotoristaRepository motoristaRepository, DocumentosDoMotorista documentos,
                           IdentidadeDoMotorista identidade,
                           @Value("${fretai.habilitacao.exigir-em-frete-de-empresa}") boolean exigirEmFreteDeEmpresa) {
        this.motoristaRepository = motoristaRepository;
        this.documentos = documentos;
        this.identidade = identidade;
        this.exigirEmFreteDeEmpresa = exigirEmFreteDeEmpresa;
    }

    @Transactional(readOnly = true)
    public Habilitacao doMotorista(UUID motoristaId) {
        return de(motoristaRepository.findById(motoristaId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Motorista não encontrado.")));
    }

    public Habilitacao de(Motorista motorista) {
        Set<String> emDia = documentos.emDia(motorista.getId());
        List<Requisito> requisitos = new ArrayList<>();
        DOCUMENTOS.forEach(d -> requisitos.add(new Requisito(d.codigo(), d.rotulo(), emDia.contains(d.codigo()))));
        requisitos.add(new Requisito("CATEGORIA_ANTT", "Categoria no RNTRC (TAC, ETC ou CTC)",
                motorista.getCategoriaAntt() != null));
        requisitos.add(new Requisito("ENQUADRAMENTO_FISCAL", "Como você recebe (autônomo, MEI ou empresa)",
                motorista.getEnquadramentoFiscal() != null));
        requisitos.add(new Requisito("CHAVE_PIX", "Chave Pix para receber", motorista.getChavePix() != null));
        requisitos.add(new Requisito("ROSTO", "Rosto conferido", identidade.podeNegociar(motorista.getId())));
        return new Habilitacao(requisitos.stream().allMatch(Requisito::atendido), List.copyOf(requisitos));
    }

    /**
     * Frete de empresa não recebe proposta nem fecha com motorista sem habilitação completa.
     *
     * @param ehOProprio a mensagem fala com o motorista ou com quem quer contratá-lo
     */
    public void exigir(Frete frete, Motorista motorista, boolean ehOProprio) {
        if (!exigirEmFreteDeEmpresa || frete.getEmpresa() == null) {
            return;
        }
        Habilitacao habilitacao = de(motorista);
        if (!habilitacao.habilitado()) {
            throw new HabilitacaoIncompletaException(habilitacao.pendentes(), ehOProprio);
        }
    }
}

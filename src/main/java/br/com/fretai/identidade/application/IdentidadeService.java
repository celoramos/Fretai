package br.com.fretai.identidade.application;

import br.com.fretai.arquivo.domain.ArmazenamentoArquivos;
import br.com.fretai.arquivo.domain.SemMetadados;
import br.com.fretai.arquivo.domain.TipoArquivo;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.identidade.application.dto.IdentidadePendenteResponse;
import br.com.fretai.identidade.application.dto.LinkResponse;
import br.com.fretai.identidade.application.dto.SituacaoIdentidadeResponse;
import br.com.fretai.identidade.domain.AcessoIdentidade;
import br.com.fretai.identidade.domain.AcessoIdentidadeRepository;
import br.com.fretai.identidade.domain.ArquivoIdentidade;
import br.com.fretai.identidade.domain.CofreBiometria;
import br.com.fretai.identidade.domain.EventosIdentidade;
import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.StatusIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.shared.exception.AcessoNegadoException;
import br.com.fretai.shared.exception.ConflitoException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.MotoristaRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cadastro facial: a selfie com prova de vida contra a foto da CNH. O verificador mede, os limiares de
 * {@code fretai.rosto} dizem se o rosto bateu, e um administrador decide: rosto que bate prova que a CNH é de
 * quem tirou a selfie, mas não que ela é do dono da conta. Para isso ele compara o nome e o CPF.
 */
@Service
public class IdentidadeService {

    /** Frete fechado e ainda andando: é aí que o contratante precisa comparar o rosto com a CNH. */
    private static final Set<StatusFrete> CONTRATANTE_VE_A_CNH = Set.of(StatusFrete.ACEITO, StatusFrete.EM_TRANSITO);

    private final VerificacaoIdentidadeRepository verificacoes;
    private final MotoristaRepository motoristas;
    private final VerificadorFacial verificador;
    private final CofreBiometria cofre;
    private final ArmazenamentoArquivos armazenamento;
    private final AcessoIdentidadeRepository acessos;
    private final FreteRepository fretes;
    private final ArquivosDoRosto arquivos;
    private final ApplicationEventPublisher eventos;
    private final double limiarCadastro;
    private final double limiarVida;
    private final long tamanhoMaximo;
    private final Duration validadeLink;

    public IdentidadeService(VerificacaoIdentidadeRepository verificacoes, MotoristaRepository motoristas,
                             VerificadorFacial verificador, CofreBiometria cofre, ArmazenamentoArquivos armazenamento,
                             AcessoIdentidadeRepository acessos, FreteRepository fretes, ArquivosDoRosto arquivos,
                             ApplicationEventPublisher eventos,
                             @Value("${fretai.rosto.limiar-cadastro}") double limiarCadastro,
                             @Value("${fretai.rosto.limiar-vida}") double limiarVida,
                             @Value("${fretai.arquivos.tamanho-maximo-bytes}") long tamanhoMaximo,
                             @Value("${fretai.arquivos.validade-link}") Duration validadeLink) {
        this.verificacoes = verificacoes;
        this.motoristas = motoristas;
        this.verificador = verificador;
        this.cofre = cofre;
        this.armazenamento = armazenamento;
        this.acessos = acessos;
        this.fretes = fretes;
        this.arquivos = arquivos;
        this.eventos = eventos;
        this.limiarCadastro = limiarCadastro;
        this.limiarVida = limiarVida;
        this.tamanhoMaximo = tamanhoMaximo;
        this.validadeLink = validadeLink;
    }

    @Transactional
    public SituacaoIdentidadeResponse enviar(UUID motoristaId, byte[] cnh, List<byte[]> quadros) {
        Motorista motorista = motoristas.findById(motoristaId).filter(Motorista::isAtivo)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Motorista não encontrado."));
        verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(motorista.getId())
                .filter(v -> v.getStatus() != StatusIdentidade.RECUSADA)
                .ifPresent(v -> {
                    throw new ConflitoException(v.getStatus() == StatusIdentidade.APROVADA
                            ? "Seu rosto já foi conferido."
                            : "Seu cadastro facial já está em revisão. Espere a resposta.");
                });
        TipoArquivo formatoSelfie = FotosDoRosto.exigirQuadros(quadros, tamanhoMaximo);
        TipoArquivo formatoCnh = FotosDoRosto.exigirImagem(cnh, "A foto da CNH", tamanhoMaximo);

        // Serviço fora do ar estoura aqui (503), antes de gravar qualquer coisa.
        ResultadoRosto medida = verificador.conferirComImagem(quadros, cnh);
        if (medida.embedding() == null) {
            throw new RegraNegocioException("Não achamos seu rosto na selfie. Tire de novo, de frente e com luz.");
        }

        String chaveCnh = chave(motoristaId, "cnh", formatoCnh);
        armazenamento.salvar(chaveCnh, SemMetadados.limpar(cnh), formatoCnh.getContentType());
        String chaveSelfie = chave(motoristaId, "selfie", formatoSelfie);
        armazenamento.salvar(chaveSelfie, SemMetadados.limpar(quadros.getFirst()), formatoSelfie.getContentType());
        return SituacaoIdentidadeResponse.de(verificacoes.save(VerificacaoIdentidade.emRevisao(motoristaId,
                medida.similaridade(), medida.confiancaVida(), verificador.provedor(), chaveCnh, chaveSelfie,
                cofre.cifrar(medida.embedding()))));
    }

    @Transactional(readOnly = true)
    public SituacaoIdentidadeResponse situacao(UUID motoristaId) {
        return verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(motoristaId)
                .map(SituacaoIdentidadeResponse::de)
                .orElse(SituacaoIdentidadeResponse.NENHUMA);
    }

    /**
     * A CNH do cadastro facial, por um link que expira. Vê o próprio motorista, o administrador e o contratante
     * de um frete fechado com ele, que precisa comparar o rosto no pátio. Cada link vira um registro de acesso.
     *
     * @param origem IP de quem pediu, para o registro de acesso
     */
    @Transactional
    public LinkResponse linkCnh(UUID motoristaId, UsuarioLogado quem, String origem) {
        boolean pode = quem.isAdmin() || quem.id().equals(motoristaId)
                || fretes.contratanteFechouCom(motoristaId, quem.id(), quem.empresaId(), CONTRATANTE_VE_A_CNH);
        if (!pode) {
            throw new AcessoNegadoException("Só quem fechou frete com este motorista vê a CNH dele.");
        }
        VerificacaoIdentidade verificacao = verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(motoristaId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Este motorista ainda não fez o cadastro facial."));
        acessos.save(new AcessoIdentidade(verificacao.getId(), ArquivoIdentidade.CNH, quem, origem));
        return new LinkResponse(armazenamento.urlAssinada(verificacao.getChaveCnh(), validadeLink),
                Instant.now().plus(validadeLink));
    }

    /** Fila do administrador, do mais antigo para o mais novo. Conta desativada sai da fila: não há o que decidir. */
    @Transactional(readOnly = true)
    public List<IdentidadePendenteResponse> pendentes() {
        List<VerificacaoIdentidade> fila = verificacoes.findByStatusOrderByCriadoEm(StatusIdentidade.EM_REVISAO);
        Map<UUID, Motorista> ativos = motoristas.findAllById(fila.stream().map(VerificacaoIdentidade::getMotoristaId).toList())
                .stream().filter(Motorista::isAtivo)
                .collect(Collectors.toMap(Motorista::getId, Function.identity()));
        return fila.stream()
                .filter(v -> ativos.containsKey(v.getMotoristaId()))
                .map(v -> IdentidadePendenteResponse.de(v, ativos.get(v.getMotoristaId()), rostoBateu(v)))
                .toList();
    }

    /** Prova de vida reprovada já chega com a confiança abaixo do limiar: o serviço devolve a chance de ser real. */
    private boolean rostoBateu(VerificacaoIdentidade v) {
        return v.getSimilaridade() != null && v.getSimilaridade() >= limiarCadastro && v.getConfiancaVida() >= limiarVida;
    }

    /** O rosto é o da CNH, e a CNH é do dono da conta: o motorista passa a negociar, e a selfie é apagada. */
    @Transactional
    public SituacaoIdentidadeResponse aprovar(UUID verificacaoId, UsuarioLogado admin) {
        VerificacaoIdentidade verificacao = carregar(verificacaoId);
        arquivos.apagarDepoisDoCommit(Stream.ofNullable(verificacao.aprovar(admin.id())).toList());
        eventos.publishEvent(new EventosIdentidade.CadastroAprovado(verificacao.getMotoristaId()));
        return SituacaoIdentidadeResponse.de(verificacao);
    }

    /** O motorista lê o motivo e pode enviar de novo. Selfie e rosto saem. */
    @Transactional
    public SituacaoIdentidadeResponse recusar(UUID verificacaoId, String motivo, UsuarioLogado admin) {
        VerificacaoIdentidade verificacao = carregar(verificacaoId);
        arquivos.apagarDepoisDoCommit(Stream.ofNullable(verificacao.recusar(admin.id(), motivo.trim())).toList());
        eventos.publishEvent(new EventosIdentidade.CadastroRecusado(verificacao.getMotoristaId(),
                verificacao.getMotivoRecusa()));
        return SituacaoIdentidadeResponse.de(verificacao);
    }

    /** A selfie em revisão, para o administrador comparar com a CNH. Cada link vira um registro de acesso. */
    @Transactional
    public LinkResponse linkSelfie(UUID verificacaoId, UsuarioLogado admin, String origem) {
        VerificacaoIdentidade verificacao = carregar(verificacaoId);
        if (verificacao.getChaveSelfie() == null) {
            throw new RegraNegocioException("A selfie só fica guardada durante a revisão.");
        }
        acessos.save(new AcessoIdentidade(verificacao.getId(), ArquivoIdentidade.SELFIE, admin, origem));
        return new LinkResponse(armazenamento.urlAssinada(verificacao.getChaveSelfie(), validadeLink),
                Instant.now().plus(validadeLink));
    }

    private VerificacaoIdentidade carregar(UUID verificacaoId) {
        return verificacoes.findById(verificacaoId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Cadastro facial não encontrado."));
    }

    /** Nada que vem do usuário vira caminho. */
    private static String chave(UUID motoristaId, String tipo, TipoArquivo formato) {
        return "identidade/%s/%s-%s.%s".formatted(motoristaId, UUID.randomUUID(), tipo, formato.getExtensao());
    }
}

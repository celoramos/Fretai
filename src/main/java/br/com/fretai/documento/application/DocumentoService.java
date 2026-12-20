package br.com.fretai.documento.application;

import br.com.fretai.arquivo.domain.ArmazenamentoArquivos;
import br.com.fretai.arquivo.domain.SemMetadados;
import br.com.fretai.arquivo.domain.TipoArquivo;
import br.com.fretai.documento.application.dto.AcessoDocumentoResponse;
import br.com.fretai.documento.application.dto.DocumentoResponse;
import br.com.fretai.documento.application.dto.LinkDocumentoResponse;
import br.com.fretai.documento.domain.AcessoDocumento;
import br.com.fretai.documento.domain.AcessoDocumentoRepository;
import br.com.fretai.documento.domain.Documento;
import br.com.fretai.documento.domain.DocumentoRepository;
import br.com.fretai.documento.domain.EventosDocumento;
import br.com.fretai.documento.domain.TipoDocumento;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.PropostaRepository;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.frete.domain.StatusProposta;
import br.com.fretai.shared.exception.AcessoNegadoException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.MotoristaRepository;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Upload e acesso a documentos. Ninguém baixa direto: pede um link, a permissão
 * é conferida, o acesso é registrado e o link expira em minutos.
 */
@Service
public class DocumentoService {

    private static final ZoneId BRASIL = ZoneId.of("America/Sao_Paulo");

    /** Depois do aceite, o contratante vê também o cofre do motorista que escolheu. */
    private static final Set<StatusFrete> CONTRATANTE_VE_COFRE = Set.of(StatusFrete.ACEITO, StatusFrete.EM_TRANSITO,
            StatusFrete.ENTREGUE, StatusFrete.PAGO);

    private final DocumentoRepository documentoRepository;
    private final AcessoDocumentoRepository acessoRepository;
    private final FreteRepository freteRepository;
    private final PropostaRepository propostaRepository;
    private final MotoristaRepository motoristaRepository;
    private final ArmazenamentoArquivos armazenamento;
    private final Duration validadeLink;
    private final long tamanhoMaximo;
    private final ApplicationEventPublisher eventos;

    public DocumentoService(DocumentoRepository documentoRepository, AcessoDocumentoRepository acessoRepository,
                            FreteRepository freteRepository, PropostaRepository propostaRepository,
                            MotoristaRepository motoristaRepository, ArmazenamentoArquivos armazenamento,
                            @Value("${fretai.arquivos.validade-link}") Duration validadeLink,
                            @Value("${fretai.arquivos.tamanho-maximo-bytes}") long tamanhoMaximo,
                            ApplicationEventPublisher eventos) {
        this.documentoRepository = documentoRepository;
        this.acessoRepository = acessoRepository;
        this.freteRepository = freteRepository;
        this.propostaRepository = propostaRepository;
        this.motoristaRepository = motoristaRepository;
        this.armazenamento = armazenamento;
        this.validadeLink = validadeLink;
        this.tamanhoMaximo = tamanhoMaximo;
        this.eventos = eventos;
    }

    /** O motorista envia para um frete em que está negociando ou que já é dele. */
    @Transactional
    public DocumentoResponse enviar(UUID freteId, TipoDocumento tipo, byte[] conteudo, UsuarioLogado quem) {
        Frete frete = freteRepository.findById(freteId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Frete não encontrado."));
        Motorista motorista = motoristaRepository.findById(quem.id())
                .orElseThrow(() -> new AcessoNegadoException("Só motoristas enviam documentos."));
        boolean participa = frete.ehMotoristaDoFrete(quem)
                || propostaRepository.existsByFreteIdAndMotoristaIdAndStatus(freteId, quem.id(), StatusProposta.ENVIADA);
        if (!participa) {
            throw new AcessoNegadoException("Envie documentos só para fretes em que você tem proposta ou foi aceito.");
        }
        return guardar(motorista, frete, tipo, conteudo, freteId.toString());
    }

    /** O motorista guarda no cofre dele: enviado uma vez, vale para todos os fretes. */
    @Transactional
    public DocumentoResponse enviarAoCofre(UUID motoristaId, TipoDocumento tipo, byte[] conteudo, UsuarioLogado quem) {
        if (!motoristaId.equals(quem.id())) {
            throw new AcessoNegadoException("Cada motorista envia só para o próprio cofre.");
        }
        Motorista motorista = motoristaRepository.findById(quem.id())
                .orElseThrow(() -> new AcessoNegadoException("Só motoristas enviam documentos."));
        return guardar(motorista, null, tipo, conteudo, "cofre");
    }

    /** O cofre do motorista, do mais novo para o mais antigo: só ele e o administrador veem a lista. */
    @Transactional(readOnly = true)
    public List<DocumentoResponse> doCofre(UUID motoristaId, UsuarioLogado quem) {
        if (!quem.isAdmin() && !motoristaId.equals(quem.id())) {
            throw new AcessoNegadoException("Só o motorista e o administrador veem o cofre de documentos.");
        }
        return documentoRepository.findByMotoristaIdAndFreteIsNullOrderByCriadoEmDesc(motoristaId).stream()
                .map(DocumentoResponse::de).toList();
    }

    private DocumentoResponse guardar(Motorista motorista, Frete frete, TipoDocumento tipo, byte[] conteudo,
                                      String pasta) {
        if (conteudo.length == 0 || conteudo.length > tamanhoMaximo) {
            throw new RegraNegocioException("O arquivo deve ter até " + tamanhoMaximo / (1024 * 1024) + " MB.");
        }
        TipoArquivo formato = TipoArquivo.detectar(conteudo)
                .orElseThrow(() -> new RegraNegocioException("Formato não aceito. Envie PDF, PNG ou JPEG."));

        // A chave não usa o nome do arquivo enviado: nada que venha do usuário vira caminho.
        String chave = "documentos/%s/%s/%s.%s".formatted(motorista.getId(), pasta, UUID.randomUUID(),
                formato.getExtensao());
        byte[] limpo = SemMetadados.limpar(conteudo);
        armazenamento.salvar(chave, limpo, formato.getContentType());
        return DocumentoResponse.de(documentoRepository.save(new Documento(motorista, frete, tipo, chave,
                formato.getContentType(), limpo.length)));
    }

    /**
     * Cada um vê só o que pode ver: a lista já vem filtrada. Depois do aceite, o contratante vê também
     * os documentos verificados do cofre do motorista escolhido.
     */
    @Transactional(readOnly = true)
    public List<DocumentoResponse> doFrete(UUID freteId, UsuarioLogado quem) {
        List<DocumentoResponse> lista = new ArrayList<>(documentoRepository.findByFreteIdOrderByCriadoEm(freteId)
                .stream()
                .filter(d -> d.podeSerVistoPor(quem))
                .map(DocumentoResponse::de)
                .toList());
        freteRepository.findById(freteId)
                .filter(f -> f.getMotorista() != null && CONTRATANTE_VE_COFRE.contains(f.getStatus()))
                .filter(f -> quem.isAdmin() || f.ehContratante(quem))
                .ifPresent(f -> documentoRepository.findByMotoristaIdAndFreteIsNullOrderByCriadoEmDesc(
                                f.getMotorista().getId()).stream()
                        .filter(Documento::isVerificado)
                        .map(DocumentoResponse::de)
                        .forEach(lista::add));
        return lista;
    }

    /**
     * @param origem IP de quem pediu, para o registro de acesso
     */
    @Transactional
    public LinkDocumentoResponse gerarLink(UUID documentoId, UsuarioLogado quem, String origem) {
        Documento documento = carregar(documentoId);
        if (!documento.podeSerVistoPor(quem) && !contratanteVeCofre(documento, quem)) {
            throw new AcessoNegadoException("A empresa só vê os documentos do motorista depois de aceitar a proposta dele.");
        }
        acessoRepository.save(new AcessoDocumento(documentoId, quem, origem));
        return new LinkDocumentoResponse(armazenamento.urlAssinada(documento.getChave(), validadeLink),
                Instant.now().plus(validadeLink));
    }

    /** Documento verificado do cofre, e quem pede contratou este motorista num frete que já fechou. */
    private boolean contratanteVeCofre(Documento documento, UsuarioLogado quem) {
        return documento.isDoCofre() && documento.isVerificado()
                && freteRepository.contratanteFechouCom(documento.getMotorista().getId(), quem.id(),
                quem.empresaId(), CONTRATANTE_VE_COFRE);
    }

    /** O dono do documento (e o administrador) pode ver quem já abriu. */
    @Transactional(readOnly = true)
    public List<AcessoDocumentoResponse> acessos(UUID documentoId, UsuarioLogado quem) {
        Documento documento = carregar(documentoId);
        if (!quem.isAdmin() && !documento.getMotorista().getId().equals(quem.id())) {
            throw new AcessoNegadoException("Só o dono do documento vê quem o acessou.");
        }
        return acessoRepository.findByDocumentoIdOrderByAcessadoEmDesc(documentoId).stream()
                .map(AcessoDocumentoResponse::de).toList();
    }

    /** Fila do administrador: nem verificado nem recusado, do mais antigo para o mais novo. */
    @Transactional(readOnly = true)
    public List<DocumentoResponse> pendentes() {
        return documentoRepository.findByVerificadoFalseAndRecusadoEmIsNullOrderByCriadoEm().stream()
                .map(DocumentoResponse::de).toList();
    }

    /** @param validoAte a validade impressa no documento; obrigatória para os tipos que vencem */
    @Transactional
    public DocumentoResponse verificar(UUID documentoId, LocalDate validoAte, UsuarioLogado admin) {
        Documento documento = carregar(documentoId);
        documento.verificar(admin.id(), validoAte, LocalDate.now(BRASIL));
        return DocumentoResponse.de(documento);
    }

    /** Recusado sai da fila; o motorista vê o motivo junto do documento e envia outro. */
    @Transactional
    public DocumentoResponse recusar(UUID documentoId, String motivo, UsuarioLogado admin) {
        Documento documento = carregar(documentoId);
        documento.recusar(admin.id(), motivo.trim());
        eventos.publishEvent(new EventosDocumento.DocumentoRecusado(documento.getId(),
                documento.getMotorista().getId(), documento.getTipo(), documento.getMotivoRecusa()));
        return DocumentoResponse.de(documento);
    }

    private Documento carregar(UUID documentoId) {
        return documentoRepository.findById(documentoId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Documento não encontrado."));
    }
}

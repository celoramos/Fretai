package br.com.fretai.frete.application;

import br.com.fretai.frete.application.dto.AbrirOcorrenciaRequest;
import br.com.fretai.frete.application.dto.OcorrenciaResponse;
import br.com.fretai.frete.application.dto.ResolverOcorrenciaRequest;
import br.com.fretai.frete.domain.Autor;
import br.com.fretai.frete.domain.EventosFrete;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.Ocorrencia;
import br.com.fretai.frete.domain.OcorrenciaRepository;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Abre, lista e resolve as ocorrências na estrada. O aviso ao suporte e às partes sai depois do commit. */
@Service
public class OcorrenciaService {

    private final OcorrenciaRepository ocorrenciaRepository;
    private final FreteRepository freteRepository;
    private final ApplicationEventPublisher eventos;

    public OcorrenciaService(OcorrenciaRepository ocorrenciaRepository, FreteRepository freteRepository,
                             ApplicationEventPublisher eventos) {
        this.ocorrenciaRepository = ocorrenciaRepository;
        this.freteRepository = freteRepository;
        this.eventos = eventos;
    }

    @Transactional
    public OcorrenciaResponse abrir(UUID freteId, AbrirOcorrenciaRequest request, UsuarioLogado quem) {
        Frete frete = frete(freteId);
        FreteService.exigir(frete.ehMotoristaDoFrete(quem) || frete.ehContratante(quem),
                "Só o motorista e quem contratou abrem ocorrência neste frete.");
        if (ocorrenciaRepository.existsByFreteIdAndResolvidaEmIsNull(freteId)) {
            throw new RegraNegocioException("Já há uma ocorrência aberta neste frete; o suporte já está cuidando.");
        }
        Ocorrencia ocorrencia = new Ocorrencia(frete, request.tipo(), request.descricao(), request.latitude(),
                request.longitude(), Autor.de(quem), Instant.now());
        ocorrenciaRepository.save(ocorrencia);
        freteRepository.save(frete);
        eventos.publishEvent(new EventosFrete.OcorrenciaAberta(ocorrencia.getId()));
        return OcorrenciaResponse.de(ocorrencia);
    }

    @Transactional(readOnly = true)
    public List<OcorrenciaResponse> doFrete(UUID freteId, UsuarioLogado quem) {
        Frete frete = frete(freteId);
        FreteService.exigir(quem.isAdmin() || frete.ehMotoristaDoFrete(quem) || frete.ehContratante(quem),
                "Só quem está no frete vê as ocorrências dele.");
        return ocorrenciaRepository.findByFreteIdOrderByAbertaEmDesc(freteId).stream()
                .map(OcorrenciaResponse::de)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<OcorrenciaResponse> abertas() {
        return ocorrenciaRepository.abertas().stream().map(OcorrenciaResponse::paraSuporte).toList();
    }

    @Transactional
    public OcorrenciaResponse resolver(UUID ocorrenciaId, ResolverOcorrenciaRequest request, UsuarioLogado quem) {
        Ocorrencia ocorrencia = ocorrenciaRepository.findById(ocorrenciaId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Ocorrência não encontrada."));
        ocorrencia.resolver(request.resolucao(), Autor.de(quem), Instant.now());
        freteRepository.save(ocorrencia.getFrete());
        eventos.publishEvent(new EventosFrete.OcorrenciaResolvida(ocorrencia.getId()));
        return OcorrenciaResponse.paraSuporte(ocorrencia);
    }

    private Frete frete(UUID id) {
        return freteRepository.findById(id).orElseThrow(() -> new RecursoNaoEncontradoException("Frete não encontrado."));
    }
}

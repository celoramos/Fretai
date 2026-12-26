package br.com.fretai.empresa.application;

import br.com.fretai.empresa.application.dto.EmpresaPendenteResponse;
import br.com.fretai.empresa.application.dto.EmpresaResponse;
import br.com.fretai.empresa.domain.Empresa;
import br.com.fretai.empresa.domain.EmpresaAnalisada;
import br.com.fretai.empresa.domain.EmpresaRepository;
import br.com.fretai.empresa.domain.SituacaoEmpresa;
import br.com.fretai.empresa.domain.UsuarioEmpresaRepository;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.util.List;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A Receita diz que o CNPJ está ativo, mas não que quem cadastrou é da empresa. Um administrador confere isso antes
 * do primeiro frete.
 */
@Service
public class AnaliseEmpresaService {

    private final EmpresaRepository empresaRepository;
    private final UsuarioEmpresaRepository usuarioEmpresaRepository;
    private final ApplicationEventPublisher eventos;

    public AnaliseEmpresaService(EmpresaRepository empresaRepository,
                                 UsuarioEmpresaRepository usuarioEmpresaRepository,
                                 ApplicationEventPublisher eventos) {
        this.empresaRepository = empresaRepository;
        this.usuarioEmpresaRepository = usuarioEmpresaRepository;
        this.eventos = eventos;
    }

    @Transactional(readOnly = true)
    public List<EmpresaPendenteResponse> pendentes() {
        return usuarioEmpresaRepository.porSituacao(SituacaoEmpresa.EM_ANALISE).stream()
                .map(EmpresaPendenteResponse::de).toList();
    }

    @Transactional
    public EmpresaResponse aprovar(UUID empresaId, UsuarioLogado admin) {
        Empresa empresa = carregar(empresaId);
        empresa.aprovar(admin.id());
        eventos.publishEvent(new EmpresaAnalisada(empresaId));
        return EmpresaResponse.de(empresa);
    }

    @Transactional
    public EmpresaResponse recusar(UUID empresaId, String motivo, UsuarioLogado admin) {
        Empresa empresa = carregar(empresaId);
        empresa.recusar(admin.id(), motivo.trim());
        eventos.publishEvent(new EmpresaAnalisada(empresaId));
        return EmpresaResponse.de(empresa);
    }

    /** A recusada volta para o fim da fila. */
    @Transactional
    public EmpresaResponse pedirNovaAnalise(UUID empresaId) {
        Empresa empresa = carregar(empresaId);
        empresa.pedirNovaAnalise();
        return EmpresaResponse.de(empresa);
    }

    private Empresa carregar(UUID empresaId) {
        return empresaRepository.findById(empresaId)
                .filter(Empresa::isAtiva)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Empresa não encontrada."));
    }
}

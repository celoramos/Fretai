package br.com.fretai.frete.api;

import br.com.fretai.frete.application.OcorrenciaService;
import br.com.fretai.frete.application.dto.AbrirOcorrenciaRequest;
import br.com.fretai.frete.application.dto.OcorrenciaResponse;
import br.com.fretai.frete.application.dto.ResolverOcorrenciaRequest;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OcorrenciaController {

    private final OcorrenciaService ocorrenciaService;

    public OcorrenciaController(OcorrenciaService ocorrenciaService) {
        this.ocorrenciaService = ocorrenciaService;
    }

    @PostMapping("/api/fretes/{id}/ocorrencias")
    @ResponseStatus(HttpStatus.CREATED)
    public OcorrenciaResponse abrir(@PathVariable UUID id, @Valid @RequestBody AbrirOcorrenciaRequest request,
                                    @AuthenticationPrincipal UsuarioLogado quem) {
        return ocorrenciaService.abrir(id, request, quem);
    }

    @GetMapping("/api/fretes/{id}/ocorrencias")
    public List<OcorrenciaResponse> doFrete(@PathVariable UUID id, @AuthenticationPrincipal UsuarioLogado quem) {
        return ocorrenciaService.doFrete(id, quem);
    }

    @GetMapping("/api/ocorrencias")
    @PreAuthorize("hasRole('ADMIN')")
    public List<OcorrenciaResponse> abertas() {
        return ocorrenciaService.abertas();
    }

    @PostMapping("/api/ocorrencias/{id}/resolucao")
    @PreAuthorize("hasRole('ADMIN')")
    public OcorrenciaResponse resolver(@PathVariable UUID id, @Valid @RequestBody ResolverOcorrenciaRequest request,
                                       @AuthenticationPrincipal UsuarioLogado quem) {
        return ocorrenciaService.resolver(id, request, quem);
    }
}

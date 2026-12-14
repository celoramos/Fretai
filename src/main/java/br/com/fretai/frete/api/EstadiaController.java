package br.com.fretai.frete.api;

import br.com.fretai.frete.application.EstadiaService;
import br.com.fretai.frete.application.dto.ChegadaRequest;
import br.com.fretai.frete.application.dto.FreteResponse;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/fretes")
public class EstadiaController {

    private final EstadiaService estadiaService;

    public EstadiaController(EstadiaService estadiaService) {
        this.estadiaService = estadiaService;
    }

    /** Com o frete aceito, a chegada à coleta; em trânsito, à entrega. */
    @PostMapping("/{id}/chegada")
    public FreteResponse registrarChegada(@PathVariable UUID id, @Valid @RequestBody ChegadaRequest request,
                                          @AuthenticationPrincipal UsuarioLogado quem) {
        return estadiaService.registrarChegada(id, request, quem);
    }
}

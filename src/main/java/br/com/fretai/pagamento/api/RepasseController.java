package br.com.fretai.pagamento.api;

import br.com.fretai.pagamento.application.PagamentoService;
import br.com.fretai.pagamento.application.dto.ReenvioResponse;
import br.com.fretai.pagamento.application.dto.RepasseParadoResponse;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Os Pix que não chegaram ao motorista e pararam de ser tentados. */
@RestController
@RequestMapping("/api/admin/repasses")
public class RepasseController {

    private final PagamentoService pagamentoService;

    public RepasseController(PagamentoService pagamentoService) {
        this.pagamentoService = pagamentoService;
    }

    @GetMapping("/parados")
    @PreAuthorize("hasRole('ADMIN')")
    public List<RepasseParadoResponse> parados() {
        return pagamentoService.repassesParados();
    }

    /** Vai para a chave Pix que o motorista tem agora. Quem mandou fica na trilha do frete. */
    @PostMapping("/{id}/reenvio")
    @PreAuthorize("hasRole('ADMIN')")
    public ReenvioResponse reenviar(@PathVariable UUID id, @AuthenticationPrincipal UsuarioLogado quem) {
        return pagamentoService.reenviarRepasse(id, quem);
    }
}

package br.com.fretai.frete.api;

import br.com.fretai.frete.application.TaxaDoServico;
import br.com.fretai.frete.application.dto.TaxaResponse;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TaxaController {

    private final TaxaDoServico taxa;

    public TaxaController(TaxaDoServico taxa) {
        this.taxa = taxa;
    }

    /** Antes de publicar ou pedir. Depois, vale a que ficou gravada no frete. */
    @GetMapping("/api/taxa")
    public TaxaResponse taxa(@AuthenticationPrincipal UsuarioLogado quem) {
        return new TaxaResponse(taxa.de(quem));
    }
}

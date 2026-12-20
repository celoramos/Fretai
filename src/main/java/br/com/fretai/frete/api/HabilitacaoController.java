package br.com.fretai.frete.api;

import br.com.fretai.frete.application.HabilitacaoAntt;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/**
 * O checklist de habilitação: o motorista vê o que falta; a empresa vê o mesmo antes de aceitar a proposta.
 * Só diz se cada item está atendido, sem número de documento nem chave Pix.
 */
@RestController
public class HabilitacaoController {

    private final HabilitacaoAntt habilitacao;

    public HabilitacaoController(HabilitacaoAntt habilitacao) {
        this.habilitacao = habilitacao;
    }

    @GetMapping("/api/motoristas/{id}/habilitacao")
    @PreAuthorize("hasRole('EMPRESA') or principal.ehOuAdmin(#id)")
    public HabilitacaoAntt.Habilitacao habilitacao(@PathVariable UUID id) {
        return habilitacao.doMotorista(id);
    }
}

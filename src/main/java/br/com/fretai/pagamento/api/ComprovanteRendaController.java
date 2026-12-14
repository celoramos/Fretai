package br.com.fretai.pagamento.api;

import br.com.fretai.pagamento.application.ComprovanteRendaService;
import br.com.fretai.pagamento.application.dto.ComprovanteRendaRequest;
import br.com.fretai.pagamento.application.dto.ComprovanteRendaResponse;
import br.com.fretai.pagamento.application.dto.VerificacaoComprovanteResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ComprovanteRendaController {

    private final ComprovanteRendaService service;

    public ComprovanteRendaController(ComprovanteRendaService service) {
        this.service = service;
    }

    /** Só o próprio motorista (ou o administrador) emite: o papel leva o CPF inteiro. */
    @PostMapping("/api/motoristas/{id}/comprovantes-renda")
    @PreAuthorize("principal.ehOuAdmin(#id)")
    @ResponseStatus(HttpStatus.CREATED)
    public ComprovanteRendaResponse emitir(@PathVariable UUID id, @Valid @RequestBody ComprovanteRendaRequest request) {
        return service.emitir(id, request);
    }

    /** Sem login: é o banco que confere. */
    @GetMapping("/api/comprovantes-renda/{codigo}")
    public VerificacaoComprovanteResponse verificar(@PathVariable String codigo) {
        return service.verificar(codigo);
    }
}

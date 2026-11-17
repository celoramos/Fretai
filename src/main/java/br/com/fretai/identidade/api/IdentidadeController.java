package br.com.fretai.identidade.api;

import br.com.fretai.identidade.application.IdentidadeService;
import br.com.fretai.identidade.application.dto.SituacaoIdentidadeResponse;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class IdentidadeController {

    private final IdentidadeService identidadeService;

    public IdentidadeController(IdentidadeService identidadeService) {
        this.identidadeService = identidadeService;
    }

    /** multipart/form-data: "cnh" (foto da CNH) e três "quadros" da selfie, JPEG ou PNG. */
    @PostMapping(value = "/api/motoristas/{id}/identidade", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('MOTORISTA') and principal.ehOuAdmin(#id)")
    @ResponseStatus(HttpStatus.CREATED)
    public SituacaoIdentidadeResponse enviar(@PathVariable UUID id, @RequestPart MultipartFile cnh,
                                             @RequestPart List<MultipartFile> quadros) throws IOException {
        List<byte[]> bytes = new ArrayList<>();
        for (MultipartFile quadro : quadros) {
            bytes.add(quadro.getBytes());
        }
        return identidadeService.enviar(id, cnh.getBytes(), bytes);
    }

    @GetMapping("/api/motoristas/{id}/identidade")
    @PreAuthorize("principal.ehOuAdmin(#id)")
    public SituacaoIdentidadeResponse situacao(@PathVariable UUID id) {
        return identidadeService.situacao(id);
    }
}

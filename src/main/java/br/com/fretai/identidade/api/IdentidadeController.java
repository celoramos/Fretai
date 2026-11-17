package br.com.fretai.identidade.api;

import br.com.fretai.identidade.application.ConferenciaSaidaService;
import br.com.fretai.identidade.application.IdentidadeService;
import br.com.fretai.identidade.application.dto.ConferenciaSaidaResponse;
import br.com.fretai.identidade.application.dto.IdentidadePendenteResponse;
import br.com.fretai.identidade.application.dto.LinkResponse;
import br.com.fretai.identidade.application.dto.RecusaIdentidadeRequest;
import br.com.fretai.identidade.application.dto.SituacaoIdentidadeResponse;
import br.com.fretai.identidade.application.dto.SituacaoSaidaResponse;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class IdentidadeController {

    private final IdentidadeService identidadeService;
    private final ConferenciaSaidaService conferenciaSaidaService;

    public IdentidadeController(IdentidadeService identidadeService, ConferenciaSaidaService conferenciaSaidaService) {
        this.identidadeService = identidadeService;
        this.conferenciaSaidaService = conferenciaSaidaService;
    }

    /** multipart/form-data: "cnh" (foto da CNH) e três "quadros" da selfie, JPEG ou PNG. */
    @PostMapping(value = "/api/motoristas/{id}/identidade", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('MOTORISTA') and principal.ehOuAdmin(#id)")
    @ResponseStatus(HttpStatus.CREATED)
    public SituacaoIdentidadeResponse enviar(@PathVariable UUID id, @RequestPart MultipartFile cnh,
                                             @RequestPart List<MultipartFile> quadros) throws IOException {
        return identidadeService.enviar(id, cnh.getBytes(), bytes(quadros));
    }

    @GetMapping("/api/motoristas/{id}/identidade")
    @PreAuthorize("principal.ehOuAdmin(#id)")
    public SituacaoIdentidadeResponse situacao(@PathVariable UUID id) {
        return identidadeService.situacao(id);
    }

    /** Link temporário da CNH do cadastro facial. POST, e não GET, porque cada chamada grava um acesso. */
    @PostMapping("/api/motoristas/{id}/identidade/cnh/link")
    public LinkResponse linkCnh(@PathVariable UUID id, @AuthenticationPrincipal UsuarioLogado quem,
                                HttpServletRequest http) {
        return identidadeService.linkCnh(id, quem, http.getRemoteAddr());
    }

    /** Fila do administrador: cadastros faciais em que o rosto não bateu com a CNH. */
    @GetMapping("/api/identidades/pendentes")
    @PreAuthorize("hasRole('ADMIN')")
    public List<IdentidadePendenteResponse> pendentes() {
        return identidadeService.pendentes();
    }

    @PostMapping("/api/identidades/{id}/aprovacao")
    @PreAuthorize("hasRole('ADMIN')")
    public SituacaoIdentidadeResponse aprovar(@PathVariable UUID id, @AuthenticationPrincipal UsuarioLogado quem) {
        return identidadeService.aprovar(id, quem);
    }

    @PostMapping("/api/identidades/{id}/recusa")
    @PreAuthorize("hasRole('ADMIN')")
    public SituacaoIdentidadeResponse recusar(@PathVariable UUID id, @Valid @RequestBody RecusaIdentidadeRequest request,
                                              @AuthenticationPrincipal UsuarioLogado quem) {
        return identidadeService.recusar(id, request.motivo(), quem);
    }

    /** A selfie em revisão. POST, e não GET, porque cada chamada grava um acesso. */
    @PostMapping("/api/identidades/{id}/selfie/link")
    @PreAuthorize("hasRole('ADMIN')")
    public LinkResponse linkSelfie(@PathVariable UUID id, @AuthenticationPrincipal UsuarioLogado quem,
                                   HttpServletRequest http) {
        return identidadeService.linkSelfie(id, quem, http.getRemoteAddr());
    }

    /** Selfie da saída, nos fretes marcados: três "quadros", JPEG ou PNG. */
    @PostMapping(value = "/api/fretes/{id}/conferencia-facial", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ConferenciaSaidaResponse conferirSaida(@PathVariable UUID id, @RequestPart List<MultipartFile> quadros,
                                                  @AuthenticationPrincipal UsuarioLogado quem) throws IOException {
        return conferenciaSaidaService.conferir(id, bytes(quadros), quem);
    }

    @GetMapping("/api/fretes/{id}/conferencia-facial")
    public SituacaoSaidaResponse situacaoSaida(@PathVariable UUID id, @AuthenticationPrincipal UsuarioLogado quem) {
        return conferenciaSaidaService.situacao(id, quem);
    }

    private static List<byte[]> bytes(List<MultipartFile> arquivos) throws IOException {
        List<byte[]> bytes = new ArrayList<>();
        for (MultipartFile arquivo : arquivos) {
            bytes.add(arquivo.getBytes());
        }
        return bytes;
    }
}

package br.com.fretai.empresa.api;

import br.com.fretai.empresa.application.AnaliseEmpresaService;
import br.com.fretai.empresa.application.EmpresaService;
import br.com.fretai.empresa.application.dto.AtualizarEmpresaRequest;
import br.com.fretai.empresa.application.dto.CadastroEmpresaRequest;
import br.com.fretai.empresa.application.dto.EmpresaPendenteResponse;
import br.com.fretai.empresa.application.dto.EmpresaResponse;
import br.com.fretai.empresa.application.dto.RecusaEmpresaRequest;
import br.com.fretai.empresa.domain.DadosCnpj;
import br.com.fretai.empresa.domain.EmpresaGateway;
import br.com.fretai.shared.api.Ordenacao;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Cadastro de empresas do marketplace e consulta pública de CNPJ.
 * As duas rotas GET convivem pelo formato: UUID tem 36 caracteres com hífens
 * nas posições fixas; CNPJ tem 14 (ou até 18 com pontos e hífen).
 */
@RestController
public class EmpresaController {

    private static final String ROTA_ID = "{id:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}}";

    private final EmpresaGateway empresaGateway;
    private final EmpresaService empresaService;
    private final AnaliseEmpresaService analise;

    public EmpresaController(EmpresaGateway empresaGateway, EmpresaService empresaService,
                             AnaliseEmpresaService analise) {
        this.empresaGateway = empresaGateway;
        this.empresaService = empresaService;
        this.analise = analise;
    }

    /** Consulta à Receita para o formulário de cadastro preencher os dados sozinho. */
    @GetMapping("/api/empresas/{cnpj:[0-9A-Za-z.\\-]{14,18}}")
    public DadosCnpj buscarNaReceita(@PathVariable String cnpj) {
        return empresaGateway.buscarPorCnpj(cnpj);
    }

    @PostMapping("/api/empresas")
    public ResponseEntity<EmpresaResponse> cadastrar(@Valid @RequestBody CadastroEmpresaRequest request) {
        EmpresaResponse empresa = empresaService.cadastrar(request);
        return ResponseEntity.created(URI.create("/api/empresas/" + empresa.id())).body(empresa);
    }

    /** Traz o telefone, que para os outros só sai no contato do frete, depois do aceite. */
    @GetMapping("/api/empresas")
    @PreAuthorize("hasRole('ADMIN')")
    public Page<EmpresaResponse> listar(
            @PageableDefault(size = 20, sort = "razaoSocial", direction = Sort.Direction.ASC) Pageable pageable) {
        return empresaService.listar(Ordenacao.permitir(pageable, "razaoSocial", "criadoEm"));
    }

    /** Fila do administrador: empresas novas esperando a aprovação, da mais antiga para a mais nova. */
    @GetMapping("/api/empresas/pendentes")
    @PreAuthorize("hasRole('ADMIN')")
    public List<EmpresaPendenteResponse> pendentes() {
        return analise.pendentes();
    }

    @PostMapping("/api/empresas/" + ROTA_ID + "/aprovacao")
    @PreAuthorize("hasRole('ADMIN')")
    public EmpresaResponse aprovar(@PathVariable UUID id, @AuthenticationPrincipal UsuarioLogado quem) {
        return analise.aprovar(id, quem);
    }

    @PostMapping("/api/empresas/" + ROTA_ID + "/recusa")
    @PreAuthorize("hasRole('ADMIN')")
    public EmpresaResponse recusar(@PathVariable UUID id, @Valid @RequestBody RecusaEmpresaRequest request,
                                   @AuthenticationPrincipal UsuarioLogado quem) {
        return analise.recusar(id, request.motivo(), quem);
    }

    /** A empresa recusada volta para a fila. */
    @PostMapping("/api/empresas/" + ROTA_ID + "/analise")
    @PreAuthorize("principal.representaOuAdmin(#id)")
    public EmpresaResponse pedirNovaAnalise(@PathVariable UUID id) {
        return analise.pedirNovaAnalise(id);
    }

    /** Só a própria empresa; para os outros existe o perfil, sem telefone. */
    @GetMapping("/api/empresas/" + ROTA_ID)
    @PreAuthorize("principal.representaOuAdmin(#id)")
    public EmpresaResponse buscar(@PathVariable UUID id) {
        return empresaService.buscar(id);
    }

    @PutMapping("/api/empresas/" + ROTA_ID)
    @PreAuthorize("principal.representaOuAdmin(#id)")
    public EmpresaResponse atualizar(@PathVariable UUID id, @Valid @RequestBody AtualizarEmpresaRequest request) {
        return empresaService.atualizar(id, request);
    }

    /** O administrador tira a empresa do ar. A própria empresa fecha a conta em {@code /api/conta/encerramento}. */
    @DeleteMapping("/api/empresas/" + ROTA_ID)
    @PreAuthorize("hasRole('ADMIN')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desativar(@PathVariable UUID id) {
        empresaService.desativar(id);
    }
}

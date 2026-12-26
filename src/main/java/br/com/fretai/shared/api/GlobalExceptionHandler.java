package br.com.fretai.shared.api;

import br.com.fretai.shared.exception.AcessoNegadoException;
import br.com.fretai.shared.exception.CadastroNecessarioException;
import br.com.fretai.shared.exception.ConflitoException;
import br.com.fretai.shared.exception.CredenciaisInvalidasException;
import br.com.fretai.shared.exception.IdentidadeNecessariaException;
import br.com.fretai.shared.exception.MuitasTentativasException;
import br.com.fretai.shared.exception.OrdenacaoInvalidaException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.hibernate.exception.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.core.PropertyReferenceException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Traduz exceções em respostas HTTP no formato ProblemDetail (RFC 9457).
 * O front recebe sempre o mesmo formato: {status, title, detail, ...}.
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(RecursoNaoEncontradoException.class)
    ProblemDetail naoEncontrado(RecursoNaoEncontradoException e) {
        return problema(HttpStatus.NOT_FOUND, "Não encontramos isso", e.getMessage());
    }

    @ExceptionHandler(CadastroNecessarioException.class)
    ProblemDetail cadastroNecessario(CadastroNecessarioException e) {
        ProblemDetail problema = problema(HttpStatus.NOT_FOUND, "Conta não encontrada", e.getMessage());
        problema.setProperty("codigo", "CADASTRO_NECESSARIO");
        problema.setProperty("email", e.getEmail());
        problema.setProperty("nome", e.getNome());
        return problema;
    }

    @ExceptionHandler(IdentidadeNecessariaException.class)
    ProblemDetail identidadeNecessaria(IdentidadeNecessariaException e) {
        ProblemDetail problema = problema(HttpStatus.UNPROCESSABLE_CONTENT, "Rosto não conferido", e.getMessage());
        problema.setProperty("codigo", "IDENTIDADE_NECESSARIA");
        return problema;
    }

    @ExceptionHandler(CredenciaisInvalidasException.class)
    ResponseEntity<ProblemDetail> credenciaisInvalidas(CredenciaisInvalidasException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                .body(problema(HttpStatus.UNAUTHORIZED, "Não deu para entrar", e.getMessage()));
    }

    /** Recurso de outra pessoa: checagem de dono no service ou @PreAuthorize no controller. */
    @ExceptionHandler({AcessoNegadoException.class, AccessDeniedException.class})
    ProblemDetail acessoNegado(RuntimeException e) {
        String detalhe = e instanceof AcessoNegadoException ? e.getMessage()
                : "Seu usuário não tem permissão para este recurso.";
        return problema(HttpStatus.FORBIDDEN, "Você não tem acesso a isso", detalhe);
    }

    @ExceptionHandler(MuitasTentativasException.class)
    ResponseEntity<ProblemDetail> muitasTentativas(MuitasTentativasException e) {
        long segundos = Math.max(1, e.getEsperar().toSeconds());
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(segundos))
                .body(problema(HttpStatus.TOO_MANY_REQUESTS, "Muitas tentativas", e.getMessage()));
    }

    @ExceptionHandler(ConflitoException.class)
    ProblemDetail conflito(ConflitoException e) {
        return problema(HttpStatus.CONFLICT, "Já está registrado", e.getMessage());
    }

    /** Transição de status inválida (ex.: concluir um frete que ainda está pendente). */
    @ExceptionHandler(IllegalStateException.class)
    ProblemDetail transicaoInvalida(IllegalStateException e) {
        return problema(HttpStatus.CONFLICT, "Não dá para fazer isso agora", e.getMessage());
    }

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    ProblemDetail edicaoConcorrente(ObjectOptimisticLockingFailureException e) {
        return problema(HttpStatus.CONFLICT, "Alguém mudou isso antes de você",
                "Este frete acabou de ser alterado por outra pessoa. Atualize e tente novamente.");
    }

    /**
     * Rede de segurança: dois cadastros iguais ao mesmo tempo passam pelo existsBy, mas a constraint UNIQUE barra.
     * No log vai só o nome da constraint: a mensagem do banco pode trazer o CPF ou o e-mail repetido.
     */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail violacaoIntegridade(DataIntegrityViolationException e) {
        log.warn("Violação de integridade: {}",
                e.getCause() instanceof ConstraintViolationException c ? c.getConstraintName() : "sem constraint");
        return problema(HttpStatus.CONFLICT, "Já está registrado", "Já existe um registro com esses dados.");
    }

    /** Inclui CEP inexistente: cada subclasse traz o próprio título. */
    @ExceptionHandler(RegraNegocioException.class)
    ProblemDetail regraNegocio(RegraNegocioException e) {
        return problema(HttpStatus.UNPROCESSABLE_CONTENT, e.getTitulo(), e.getMessage());
    }

    /** ViaCEP, BrasilAPI e afins fora do ar ou lentos demais. */
    @ExceptionHandler(ServicoExternoIndisponivelException.class)
    ProblemDetail servicoExternoIndisponivel(ServicoExternoIndisponivelException e) {
        log.error("Falha ao consultar serviço externo: {}", e.getTitulo(), e);
        return problema(HttpStatus.SERVICE_UNAVAILABLE, e.getTitulo(), e.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ProblemDetail argumentoInvalido(IllegalArgumentException e) {
        return problema(HttpStatus.BAD_REQUEST, "Não entendemos o pedido", e.getMessage());
    }

    /** ?sort=campoQueNaoExiste: erro de quem chamou, não do servidor. */
    @ExceptionHandler(PropertyReferenceException.class)
    ProblemDetail ordenacaoInvalida(PropertyReferenceException e) {
        return problema(HttpStatus.BAD_REQUEST, "Ordenação inválida",
                "Não é possível ordenar por \"" + e.getPropertyName() + "\".");
    }

    /** ?sort= por um campo que existe, mas que a lista não deixa usar. */
    @ExceptionHandler(OrdenacaoInvalidaException.class)
    ProblemDetail ordenacaoNaoPermitida(OrdenacaoInvalidaException e) {
        return problema(HttpStatus.BAD_REQUEST, "Ordenação inválida", e.getMessage());
    }

    /** Erros de @Valid: devolve a lista campo → mensagem para o front marcar o formulário. */
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
                                                                  HttpHeaders headers, HttpStatusCode status,
                                                                  WebRequest request) {
        Map<String, String> erros = new LinkedHashMap<>();
        for (FieldError erro : ex.getBindingResult().getFieldErrors()) {
            erros.putIfAbsent(erro.getField(), erro.getDefaultMessage());
        }
        ProblemDetail problema = problema(HttpStatus.BAD_REQUEST, "Confira os campos",
                "Um ou mais campos estão inválidos.");
        problema.setProperty("erros", erros);
        return ResponseEntity.badRequest().body(problema);
    }

    /** JSON quebrado, ou um campo com tipo que não bate (texto onde vai número, enum que não existe). */
    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException ex,
                                                                  HttpHeaders headers, HttpStatusCode status,
                                                                  WebRequest request) {
        return ResponseEntity.badRequest().body(problema(HttpStatus.BAD_REQUEST, "Não entendemos o pedido",
                "Não foi possível ler os dados enviados. Confira o formato."));
    }

    /** Valor da URL que não vira o tipo esperado, como um id que não é UUID. O valor em si não volta na resposta. */
    @Override
    protected ResponseEntity<Object> handleTypeMismatch(TypeMismatchException ex, HttpHeaders headers,
                                                        HttpStatusCode status, WebRequest request) {
        String nome = ex instanceof MethodArgumentTypeMismatchException doMetodo ? doMetodo.getName()
                : ex.getPropertyName();
        String detalhe = nome == null ? "Um dos valores informados está em formato inválido."
                : "O valor informado em \"" + nome + "\" está em formato inválido.";
        return ResponseEntity.badRequest().body(problema(HttpStatus.BAD_REQUEST, "Não entendemos o pedido", detalhe));
    }

    @Override
    protected ResponseEntity<Object> handleMaxUploadSizeExceededException(MaxUploadSizeExceededException ex,
                                                                          HttpHeaders headers, HttpStatusCode status,
                                                                          WebRequest request) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(status,
                "O arquivo enviado passa do tamanho máximo permitido.");
        problema.setTitle("Arquivo grande demais");
        return ResponseEntity.status(status).body(problema);
    }

    /** Chegou a um controller sem estar autenticado (rota pública que chama algo protegido). */
    @ExceptionHandler(AuthenticationException.class)
    ResponseEntity<ProblemDetail> naoAutenticado(AuthenticationException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                .body(problema(HttpStatus.UNAUTHORIZED, "Entre na sua conta",
                        "Sua sessão terminou. Entre de novo para continuar."));
    }

    /**
     * O que ninguém previu. Sem este método a resposta sairia no formato padrão do Spring Boot, diferente
     * do resto da API. O detalhe fica no log: a resposta não conta nada de dentro do sistema.
     */
    @ExceptionHandler(Exception.class)
    ProblemDetail erroInesperado(Exception e) {
        log.error("Erro inesperado", e);
        ProblemDetail problema = problema(HttpStatus.INTERNAL_SERVER_ERROR, "Erro do nosso lado",
                "Algo deu errado do nosso lado. Tente de novo em instantes.");
        // O código da requisição liga o que o usuário viu à linha do log.
        problema.setProperty("requestId", MDC.get(IdDaRequisicaoFilter.CHAVE_MDC));
        return problema;
    }

    private static ProblemDetail problema(HttpStatus status, String titulo, String detalhe) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(status, detalhe);
        problema.setTitle(titulo);
        return problema;
    }
}

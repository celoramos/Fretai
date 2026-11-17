# Verificação facial dos motoristas — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** selfie com prova de vida comparada com a CNH no cadastro do motorista (obrigatória para negociar) e, nos fretes em que o contratante marca, de novo na saída da carga, com liberação manual pelo contratante quando a conferência falha.

**Architecture:** serviço Python sem estado (`servicos/rosto`, FastAPI + uniface) que só mede (rosto achado, vida, similaridade, embedding). O módulo Java novo `identidade` decide com limiares do `application.yml`, guarda o resultado e o embedding cifrado e responde às portas que `frete` e `reputacao` já perguntam. O front ganha câmera na própria página, a marcação no frete, o botão de liberar e a fila do admin.

**Tech Stack:** Java 21+ / Spring Boot 4.1 / JPA / Flyway (H2 nos testes) · Python 3.11+ / FastAPI / uniface[cpu] · React 19 / Vite / TypeScript.

**Spec:** `docs/superpowers/specs/2026-11-17-verificacao-facial-design.md`

## Global Constraints

- Camadas e módulos: `api → application → domain ← infra`, sem ciclo entre módulos (`ArquiteturaTest`). `identidade` depende de `frete`, `usuario`, `arquivo`, `reputacao` e `shared`; **nenhum módulo depende de `identidade`**, exceto `notificacao`, que só escuta o evento dele.
- Toda integração atrás de interface, com a versão local como padrão: `fretai.rosto.provedor=fake` (padrão) | `uniface`.
- Banco: arquivos novos `V19__frete_exigir_rosto.sql` (Task 3) e `V20__identidade_facial.sql` (Task 4, com as três tabelas do módulo). O spec falava num `V19` só; foram divididos para nenhuma tarefa editar uma migration já commitada. Tipos portáveis H2/PostgreSQL (embedding cifrado em `VARCHAR(4096)`, base64).
- A selfie nunca é gravada, exceto enquanto `EM_REVISAO`; é apagada do armazenamento na decisão do admin e na desativação. Embedding: AES-GCM, chave `FRETAI_ROSTO_CHAVE` (base64 de 32 bytes).
- Modelos do serviço: só BlazeFace (detecção), EdgeFace (comparação) e MiniFASNet V2 (prova de vida). ArcFace e SCRFD proibidos (pesos de uso não comercial).
- Erros em ProblemDetail; motorista sem identidade aprovada → **422** com `codigo: "IDENTIDADE_NECESSARIA"`.
- Textos exatos do spec: "Exigir conferência do rosto do motorista na saída", "Pede rosto na saída", "Rosto conferido", "Rosto conferido na saída", "Conferir meu rosto", "Não bateu. Tente de novo ou peça para {contratante} liberar a saída.", "Liberar saída", "Conferi o motorista pessoalmente com a CNH", observação na trilha "Saída liberada pelo contratante, sem conferência facial."
- Números do spec: 3 quadros por selfie; até 3 tentativas em 10 min na saída; conferência vale 15 min; `exigir_rosto_saida` nasce `FALSE`.
- Commits: Conventional Commits em português, sem acento no título, como o histórico; **no máximo 20 commits hoje, contando o deste plano**. Um commit por tarefa.
- Maven nesta máquina: `JAVA_HOME=/c/Users/marce/.jdks/openjdk-27.0.1.0.3 ./mvnw.cmd ...` (sem Java no PATH).

## Review Focus

1. **Spam de tentativas na saída** (motorista apertando de novo e de novo): a 4ª tentativa em 10 min recebe 422 sem chamar o serviço de rosto. Teste em Task 6.
2. **Liberação fora de hora** (antes de qualquer falha, depois de o motorista já ter saído, ou por quem não é o contratante): 422/409/403, e o frete não muda. Testes em Task 7.
3. **Desativação no meio da revisão**: o motorista desativado com verificação `EM_REVISAO` perde selfie (arquivo apagado) e embedding. Teste em Task 8.
4. **Marcação mudada depois da proposta**: `PUT /api/fretes/{id}` com `exigirRostoNaSaida` diferente depois da primeira proposta é recusado (422), e a marcação fica como estava. Teste em Task 3.
5. **Câmera negada ou ausente no celular**: o front mostra o motivo em português e não oferece a galeria. Teste da função pura em Task 10.

---

### Task 1: Serviço de rosto em Python

**Files:**
- Create: `servicos/rosto/app.py`, `servicos/rosto/motor.py`, `servicos/rosto/requirements.txt`, `servicos/rosto/Dockerfile`, `servicos/rosto/README.md`, `servicos/rosto/testes/test_app.py`
- Modify: `docker-compose.yml` (serviço `rosto`; `app` ganha `FRETAI_ROSTO_PROVEDOR: uniface`, `FRETAI_ROSTO_URL: http://rosto:8090`, `FRETAI_ROSTO_TOKEN`), `.gitignore` (`__pycache__/`, `.venv/`)

**Interfaces:**
- Produces (HTTP, consumido pela Task 2):
  - `GET /saude` → `{"ok": true}`
  - `POST /v1/conferir` multipart, cabeçalho `X-Rosto-Token: <FRETAI_ROSTO_TOKEN>`. Campos: `quadros` (1 a 5 arquivos JPEG/PNG), e exatamente um de `referencia_imagem` (arquivo) ou `referencia_embedding` (texto base64 de float32 little-endian). Resposta 200: `{"rostoEncontrado": bool, "vivo": bool, "confiancaVida": float, "similaridade": float|null, "embedding": str|null}`. 401 sem token ou com token errado; 422 sem quadros ou com as duas referências ou nenhuma.
- `motor.py`: `class Motor` com `rostos(imagem: np.ndarray) -> list[Rosto]`, `vivo(imagem, rosto) -> tuple[bool, float]`, `embedding(imagem, rosto) -> np.ndarray` (normalizado). `app.criar_app(motor: Motor, token: str) -> FastAPI`, para os testes injetarem um motor falso.

- [ ] **Step 1: Write the failing tests** em `testes/test_app.py`, com um `MotorFalso` que devolve um rosto por imagem e embeddings fixos:
  - `test_sem_token_responde_401`
  - `test_sem_quadros_responde_422`
  - `test_com_as_duas_referencias_responde_422`
  - `test_mesma_pessoa_da_similaridade_1` → `similaridade == pytest.approx(1.0)` e `embedding` decodifica para o vetor médio normalizado dos quadros
  - `test_quadro_sem_rosto_da_rosto_encontrado_falso` → `rostoEncontrado is False`, `similaridade is None`
  - `test_um_quadro_falso_derruba_vivo` → `vivo is False` e `confiancaVida` igual à menor confiança dos quadros
  - `test_referencia_por_embedding_base64`
- [ ] **Step 2: Run** `python -m pytest servicos/rosto/testes -q`. Expected: FAIL (`app` não existe).
- [ ] **Step 3: Implement** `app.py` (FastAPI + `python-multipart`, token comparado com `hmac.compare_digest`, imagens decodificadas com OpenCV, mais de um rosto num quadro usa o maior). Embedding do pedido = média normalizada dos quadros. Similaridade = cosseno. `motor.py` envolve BlazeFace, EdgeFace e MiniFASNet V2 do uniface (conferir os nomes de import na documentação do uniface: quickstart, recognition e spoofing). `requirements.txt` com versões fixas e `Dockerfile` (`python:3.12-slim`) que baixa os pesos no build, pelo cache offline do uniface, e sobe o `uvicorn` na 8090.
- [ ] **Step 4: Run** `python -m pytest servicos/rosto/testes -q`. Expected: 7 passed.
- [ ] **Step 5: Commit** `feat(rosto): servico python que mede rosto, prova de vida e semelhanca com o uniface`

### Task 2: Porta `VerificadorFacial`, versão falsa, cliente uniface e cofre do embedding

**Files:**
- Create (em `src/main/java/br/com/fretai/identidade/`): `domain/VerificadorFacial.java`, `domain/ResultadoRosto.java`, `domain/CofreBiometria.java`, `infra/FakeVerificadorFacial.java`, `infra/UnifaceVerificadorFacial.java`, `infra/AesCofreBiometria.java`
- Modify: `src/main/resources/application.yml` (bloco `fretai.rosto`), `application-example.yml`
- Test: `src/test/java/br/com/fretai/identidade/infra/UnifaceVerificadorFacialTest.java`, `.../AesCofreBiometriaTest.java`, `.../FakeVerificadorFacialTest.java`

**Interfaces:**
- Produces:
  - `record ResultadoRosto(boolean rostoEncontrado, boolean vivo, double confiancaVida, Double similaridade, byte[] embedding)`
  - `interface VerificadorFacial { String provedor(); ResultadoRosto conferirComImagem(List<byte[]> quadros, byte[] referencia); ResultadoRosto conferirComEmbedding(List<byte[]> quadros, byte[] embedding); }`. Serviço fora do ar ou com resposta inválida → `ServicoExternoIndisponivelException("Conferência facial indisponível", ...)`.
  - `interface CofreBiometria { String cifrar(byte[] embedding); byte[] decifrar(String cifrado); }`
  - Configuração: `fretai.rosto.provedor: ${FRETAI_ROSTO_PROVEDOR:fake}`, `url: ${FRETAI_ROSTO_URL:http://localhost:8090}`, `token: ${FRETAI_ROSTO_TOKEN:}`, `timeout: 10s`, `chave: ${FRETAI_ROSTO_CHAVE:}`, `limiar-cadastro: 0.35`, `limiar-saida: 0.45`, `limiar-vida: 0.70`, `exigir-identidade: true`, `validade-conferencia: 15m`, `tentativas: 3`, `janela-tentativas: 10m`, `fake.aprovar: true`.
- `FakeVerificadorFacial` (`@ConditionalOnProperty(name="fretai.rosto.provedor", havingValue="fake", matchIfMissing=true)`): com `fake.aprovar=true` devolve `(true, true, 0.99, 0.99, <32 bytes fixos>)`, e com `false` devolve similaridade `0.10`. `UnifaceVerificadorFacial` (`havingValue="uniface"`) usa `RestClients.comTimeout` (`shared/infra`) com o multipart da Task 1.

- [ ] **Step 1: Write the failing tests:** `AesCofreBiometriaTest.cifraEDecifraDeVolta`, `.cadaCifragemTemIvDiferente`, `.chaveErradaNaoDecifra` (lança); `UnifaceVerificadorFacialTest` com `ServidorHttpFalso`: `.mandaTokenEQuadros` (confere o cabeçalho `X-Rosto-Token` e o corpo multipart), `.leResposta` (campos e embedding base64), `.servicoFora_viraServicoExternoIndisponivel` (status 500 e conexão recusada); `FakeVerificadorFacialTest.reprovaQuandoConfigurado`.
- [ ] **Step 2: Run** `JAVA_HOME=/c/Users/marce/.jdks/openjdk-27.0.1.0.3 ./mvnw.cmd -q test -Dtest='AesCofreBiometriaTest,UnifaceVerificadorFacialTest,FakeVerificadorFacialTest'`. Expected: FAIL de compilação.
- [ ] **Step 3: Implement.** `AesCofreBiometria`: AES/GCM/NoPadding, IV aleatório de 12 bytes antes do texto cifrado, tudo em base64. Sem chave: gera uma aleatória e loga `WARN`, como `FRETAI_JWT_SEGREDO`.
- [ ] **Step 4: Run** os mesmos testes. Expected: PASS.
- [ ] **Step 5: Commit** `feat(identidade): porta do verificador facial, versao falsa, cliente do servico de rosto e cofre do embedding`

### Task 3: Marcação "exigir rosto na saída" no frete

**Files:**
- Create: `src/main/resources/db/migration/V19__frete_exigir_rosto.sql`
- Modify: `frete/domain/Frete.java`, `frete/application/dto/PublicarFreteRequest.java`, `SolicitarFreteRequest.java`, `FreteResponse.java`, `frete/application/FreteService.java` (`solicitar`), `PublicacaoFreteService.java` (`publicar`, `revisar`), todo `new SolicitarFreteRequest(` e `new PublicarFreteRequest(` nos testes
- Test: `src/test/java/br/com/fretai/frete/domain/FreteTest.java`, `MarketplaceApiIntegrationTest.java`

**Interfaces:**
- Produces: coluna `frete.exigir_rosto_saida BOOLEAN NOT NULL DEFAULT FALSE`; `Frete.isExigirRostoNaSaida()`; `Frete.definirExigenciaDeRosto(boolean exigir)`, que fora de `PUBLICADO` só aceita o mesmo valor e, se for diferente, lança `RegraNegocioException("A exigência do rosto na saída não muda depois da primeira proposta.")`; componente `boolean exigirRostoNaSaida` no fim dos dois requests e em `FreteResponse` (logo depois de `complemento`).

- [ ] **Step 1: Write the failing tests:** `FreteTest.exigenciaDeRosto_comecaDesligada`, `.exigenciaDeRosto_mudaEnquantoPublicado`, `.exigenciaDeRosto_naoMudaDepoisDaProposta` (depois de `receberProposta`, `definirExigenciaDeRosto(true)` lança e o valor continua `false`); `MarketplaceApiIntegrationTest.publicaComExigenciaDeRosto_eRespostaTrazOCampo`; `.editarExigenciaDepoisDaProposta_responde422` (Review Focus 4).
- [ ] **Step 2: Run** `... ./mvnw.cmd -q test -Dtest='FreteTest,MarketplaceApiIntegrationTest'`. Expected: FAIL.
- [ ] **Step 3: Implement.** O service chama `definirExigenciaDeRosto` depois de criar ou revisar.
- [ ] **Step 4: Run** `... ./mvnw.cmd -q verify`. Expected: BUILD SUCCESS (os testes antigos seguem passando com `false`).
- [ ] **Step 5: Commit** `feat(frete): contratante marca se o frete exige conferencia do rosto na saida`

### Task 4: Cadastro facial do motorista

**Files:**
- Create: `identidade/domain/StatusIdentidade.java`, `VerificacaoIdentidade.java`, `VerificacaoIdentidadeRepository.java`, `AcessoIdentidade.java`, `AcessoIdentidadeRepository.java`; `identidade/application/IdentidadeService.java`, `dto/SituacaoIdentidadeResponse.java`, `dto/LinkResponse.java`; `identidade/api/IdentidadeController.java`
- Create: `src/main/resources/db/migration/V20__identidade_facial.sql`, com as tabelas `verificacao_identidade`, `acesso_identidade` e `conferencia_saida` (a última é usada na Task 6)
- Modify: `arquivo/domain/ArmazenamentoArquivos.java` (+ `void apagar(String chave)`), `LocalArmazenamentoArquivos.java`, `S3ArmazenamentoArquivos.java`
- Test: `identidade/domain/VerificacaoIdentidadeTest.java`, `src/test/java/br/com/fretai/IdentidadeIntegrationTest.java`

**Interfaces:**
- Consumes: `VerificadorFacial`, `CofreBiometria`, `ArmazenamentoArquivos`, `TipoArquivo.detectar`.
- Produces:
  - `enum StatusIdentidade { APROVADA, EM_REVISAO, RECUSADA }`
  - `VerificacaoIdentidade` (campos do spec: `motoristaId`, `status`, `similaridade`, `confiancaVida`, `provedor`, `chaveCnh`, `chaveSelfie` (nulo fora da revisão), `embeddingCifrado`, `decididoPor`, `decididoEm`, `motivoRecusa`, `criadoEm`). Métodos: `static aprovada(...)`, `static emRevisao(...)`, `String aprovar(UUID admin)` e `String recusar(UUID admin, String motivo)`, que devolvem a chave da selfie a apagar (`recusar` também zera o embedding), e `List<String> apagarBiometria()`.
  - Repositório: `Optional<VerificacaoIdentidade> findFirstByMotoristaIdOrderByCriadoEmDesc(UUID)`, `List<VerificacaoIdentidade> findByStatusOrderByCriadoEm(StatusIdentidade)`, `List<VerificacaoIdentidade> findByMotoristaId(UUID)`.
  - `record SituacaoIdentidadeResponse(String status /* NENHUMA|APROVADA|EM_REVISAO|RECUSADA */, String motivoRecusa, Instant enviadaEm, Instant decididaEm)`
  - `record LinkResponse(URI url, Instant expiraEm)`
  - `POST /api/motoristas/{id}/identidade` (multipart: `cnh` + `quadros` ×3; `@PreAuthorize("hasRole('MOTORISTA') and #id == principal.id")`) → 201 `SituacaoIdentidadeResponse`. Decisão: `rostoEncontrado && vivo && confiancaVida >= limiar-vida && similaridade >= limiar-cadastro` → APROVADA; senão EM_REVISAO, com a selfie (1º quadro) gravada. 409 se já houver APROVADA ou EM_REVISAO. 503 se o serviço estiver fora, sem gravar nada. Chaves: `identidade/{motoristaId}/{uuid}-cnh.{ext}` e `...-selfie.jpg`.
  - `GET /api/motoristas/{id}/identidade` (o próprio motorista e o admin) → `SituacaoIdentidadeResponse` (`NENHUMA` quando não há nenhuma).

- [ ] **Step 1: Write the failing tests:** `VerificacaoIdentidadeTest.aprovarSoEmRevisao`, `.recusarZeraEmbeddingEDevolveSelfie`, `.apagarBiometriaDevolveChaves`; `IdentidadeIntegrationTest.cadastroAprovado_naoGuardaSelfie` (fake aprovando: status APROVADA e nenhum arquivo `-selfie` em `target/arquivos-teste/identidade`), `.cadastroReprovado_vaiParaRevisao` (`@TestPropertySource fretai.rosto.fake.aprovar=false` numa classe aninhada ou separada), `.quadroQueNaoEImagem_responde422`, `.segundoEnvioComAprovada_responde409`, `.outroMotorista_responde403`, `.servicoFora_responde503ENaoGrava` (`@MockitoBean VerificadorFacial` lançando).
- [ ] **Step 2: Run** `... ./mvnw.cmd -q test -Dtest='VerificacaoIdentidadeTest,IdentidadeIntegrationTest'`. Expected: FAIL.
- [ ] **Step 3: Implement.** Mesmo formato do `DocumentoService` (tamanho máximo `fretai.arquivos.tamanho-maximo-bytes`, formato pelos primeiros bytes).
- [ ] **Step 4: Run** os mesmos testes. Expected: PASS.
- [ ] **Step 5: Commit** `feat(identidade): cadastro facial do motorista com selfie comparada a CNH`

### Task 5: Sem rosto conferido, o motorista não negocia

**Files:**
- Create: `frete/domain/IdentidadeDoMotorista.java`, `identidade/application/IdentidadeDoMotoristaPorRosto.java`, `shared/exception/IdentidadeNecessariaException.java`
- Modify: `shared/api/GlobalExceptionHandler.java`, `frete/application/PropostaService.java` (`enviar`, `aceitar`), `FreteService.java` (`aceitar`), `src/test/resources/application-test.yml` (`fretai.rosto.exigir-identidade: false`), `FreteServiceTest`/`PropostaServiceTest` (novo parâmetro de construtor)
- Test: `src/test/java/br/com/fretai/IdentidadeNecessariaIntegrationTest.java`

**Interfaces:**
- Produces:
  - `interface IdentidadeDoMotorista { boolean podeNegociar(UUID motoristaId); boolean saidaConferida(UUID freteId, UUID motoristaId); boolean saidaNaoConferida(UUID freteId); }`. Nesta tarefa só `podeNegociar` tem efeito: devolve `true` quando `exigir-identidade=false` e, senão, só com a última verificação APROVADA. Os outros dois métodos entram na Task 6.
  - `IdentidadeNecessariaException()` → 422, `title "Rosto não conferido"`, `detail "Confira seu rosto no Perfil antes de negociar fretes."`, `codigo "IDENTIDADE_NECESSARIA"`.
  - A exigência vale para o motorista da proposta, venha ela de quem vier, em `enviar` e em `aceitar`, e para o aceite direto.

- [ ] **Step 1: Write the failing tests** (classe com `fretai.rosto.exigir-identidade=true`): `.propostaSemIdentidade_responde422ComCodigo`, `.aceiteDiretoSemIdentidade_responde422`, `.contratantePropoeAMotoristaSemIdentidade_responde422`, `.comIdentidadeAprovada_propostaPassa` (faz o cadastro facial pela API, com o fake aprovando).
- [ ] **Step 2: Run** `... -Dtest=IdentidadeNecessariaIntegrationTest`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `... ./mvnw.cmd -q verify`. Expected: BUILD SUCCESS, com `ArquiteturaTest` passando.
- [ ] **Step 5: Commit** `feat(frete): motorista sem rosto conferido nao manda proposta nem aceita frete`

### Task 6: Conferência na saída e aviso ao contratante

**Files:**
- Create: `identidade/domain/ConferenciaSaida.java`, `ConferenciaSaidaRepository.java`, `EventosIdentidade.java`; `identidade/application/ConferenciaSaidaService.java`, `dto/ConferenciaSaidaResponse.java`, `dto/SituacaoSaidaResponse.java`
- Modify: `IdentidadeController.java`, `IdentidadeDoMotoristaPorRosto.java`, `frete/domain/Frete.java` (`iniciarTransporte(Autor, String observacao)`), `frete/application/FreteService.java` (`iniciarTransporte`), `notificacao/domain/TipoNotificacao.java` (+ `SAIDA_NAO_CONFERIDA`), `notificacao/application/AvisosDoFrete.java`
- Test: `src/test/java/br/com/fretai/ConferenciaSaidaIntegrationTest.java`, `notificacao/...` (teste do aviso no padrão dos que existem)

**Interfaces:**
- Produces:
  - `record EventosIdentidade.SaidaNaoConferida(UUID freteId, UUID motoristaId)`, publicado só na **primeira** falha do frete.
  - `POST /api/fretes/{id}/conferencia-facial` (multipart `quadros` ×3, só o motorista do frete) → `ConferenciaSaidaResponse(boolean aprovada, boolean falhaTecnica, int tentativasRestantes)`. 422 se o frete não exige rosto, não está ACEITO ou já houve 3 tentativas na janela (Review Focus 1, sem chamar o verificador). `IdentidadeNecessariaException` sem identidade aprovada. Serviço fora do ar → grava a falha com `falhaTecnica=true` e responde 200 `aprovada=false`.
  - `GET /api/fretes/{id}/conferencia-facial` (motorista ou contratante) → `SituacaoSaidaResponse(boolean exigida, boolean conferida, boolean falhou, int tentativasRestantes)`.
  - `FreteService.iniciarTransporte`: num frete marcado, quem não é admin precisa de `saidaConferida` (aprovada há menos de 15 min), senão `RegraNegocioException("Este frete pede a conferência do rosto na saída. Tire a selfie antes de iniciar.")`. Com ela, a observação na trilha é "Rosto conferido na saída.".
  - Aviso: `TipoNotificacao.SAIDA_NAO_CONFERIDA` para o telefone do contratante, com o texto "A conferência do rosto de {motorista} na saída de {rota} não bateu. Confira a CNH no app e libere a saída se for ele." e os parâmetros `[motorista, rota]`.

- [ ] **Step 1: Write the failing tests:** `.freteMarcado_iniciarSemConferencia_responde422`, `.conferenciaAprovada_iniciaComObservacao` (o evento EM_TRANSITO traz "Rosto conferido na saída."), `.freteSemMarcacao_iniciaDireto`, `.freteSemMarcacao_conferenciaResponde422`, `.quartaTentativa_responde422SemChamarVerificador` (`@MockitoSpyBean` no verificador, `verify(..., times(3))`), `.servicoFora_contaComoFalha`, `.primeiraFalhaAvisaContratanteUmaVez` (`@MockitoBean Notificador`).
- [ ] **Step 2: Run** `... -Dtest=ConferenciaSaidaIntegrationTest`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `... ./mvnw.cmd -q verify`. Expected: BUILD SUCCESS.
- [ ] **Step 5: Commit** `feat(identidade): selfie na saida do frete marcado, com limite de tentativas e aviso ao contratante`

### Task 7: Contratante libera a saída e vê a CNH

**Files:**
- Modify: `frete/application/FreteService.java` (+ `liberarSaida`), `frete/api/FreteController.java`, `identidade/application/IdentidadeService.java` (+ `linkCnh`), `IdentidadeController.java`
- Test: `src/test/java/br/com/fretai/LiberacaoSaidaIntegrationTest.java`

**Interfaces:**
- Produces:
  - `POST /api/fretes/{id}/saida/liberacao` → `FreteResponse`. Só o contratante (403 para os outros). Precisa de frete marcado e de `saidaNaoConferida`, senão `RegraNegocioException("Só dá para liberar a saída depois de uma conferência do rosto que falhou.")`. Faz `frete.iniciarTransporte(Autor.de(quem), "Saída liberada pelo contratante, sem conferência facial.")` e publica `TransporteIniciado`. Frete fora de ACEITO → 409, pela máquina de estados.
  - `POST /api/motoristas/{id}/identidade/cnh/link` → `LinkResponse`. Podem pedir o admin, o próprio motorista e o contratante de um frete ACEITO ou EM_TRANSITO com esse motorista (`FreteRepository`: nova consulta derivada `existsByMotoristaIdAndStatusInAndEmpresaIdOrClienteId...`; quem implementa escolhe o JPQL). Cada link grava um `AcessoIdentidade`.

- [ ] **Step 1: Write the failing tests:** `.liberarDepoisDaFalha_iniciaComObservacaoEAutorContratante`, `.liberarSemFalha_responde422`, `.liberarDepoisDeSaido_responde409`, `.motoristaTentaLiberar_responde403` (Review Focus 2), `.contratanteVeCnhERegistraAcesso`, `.outraEmpresaNaoVeCnh_responde403`.
- [ ] **Step 2: Run** `... -Dtest=LiberacaoSaidaIntegrationTest`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `... ./mvnw.cmd -q verify`. Expected: BUILD SUCCESS.
- [ ] **Step 5: Commit** `feat(frete): contratante libera a saida quando o rosto nao bate, depois de ver a CNH`

### Task 8: Fila do admin, selo no perfil e apagar a biometria na desativação

**Files:**
- Create: `reputacao/domain/RostoConferido.java`, `identidade/application/RostoConferidoDoMotorista.java`, `identidade/application/ApagarBiometriaAoDesativar.java`, `usuario/domain/MotoristaDesativado.java`, `identidade/application/dto/IdentidadePendenteResponse.java`
- Modify: `IdentidadeService.java` (`pendentes`, `aprovar`, `recusar`, `linkSelfie`), `IdentidadeController.java`, `reputacao/application/ReputacaoService.java`, `reputacao/application/dto/PerfilMotoristaResponse.java`, `usuario/application/UsuarioService.java` (`desativarMotorista` publica o evento)
- Test: `IdentidadeAdminIntegrationTest.java`, `ReputacaoIntegrationTest.java`

**Interfaces:**
- Produces:
  - `GET /api/identidades/pendentes` (admin) → `List<IdentidadePendenteResponse(UUID id, UUID motoristaId, String nomeMotorista, Double similaridade, Double confiancaVida, Instant enviadaEm)>`, do mais antigo para o mais novo.
  - `POST /api/identidades/{id}/aprovacao` e `POST /api/identidades/{id}/recusa` (corpo `{ "motivo": "..." }`, 1 a 300 caracteres) → `SituacaoIdentidadeResponse`. As duas apagam o arquivo da selfie.
  - `POST /api/identidades/{id}/selfie/link` e `POST /api/identidades/{id}/cnh/link` (admin, só EM_REVISAO para a selfie) → `LinkResponse`, com o acesso gravado.
  - `interface RostoConferido { Optional<Instant> desde(UUID motoristaId); }`. `PerfilMotoristaResponse` ganha `boolean rostoConferido, Instant rostoConferidoEm` no fim, via `ObjectProvider`, como `DocumentosVerificados`.
  - `record MotoristaDesativado(UUID motoristaId)`. O `@EventListener` síncrono apaga a selfie e zera o embedding de todas as verificações do motorista.

- [ ] **Step 1: Write the failing tests:** `.filaMostraSoEmRevisao`, `.aprovarApagaSelfieELiberaNegociacao`, `.recusarMostraMotivoAoMotorista`, `.naoAdmin_responde403`, `.desativarEmRevisaoApagaSelfieEEmbedding` (Review Focus 3); `ReputacaoIntegrationTest.perfilMostraRostoConferido`.
- [ ] **Step 2: Run** `... -Dtest='IdentidadeAdminIntegrationTest,ReputacaoIntegrationTest'`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `... ./mvnw.cmd -q verify`. Expected: BUILD SUCCESS.
- [ ] **Step 5: Commit** `feat(identidade): fila do admin, selo de rosto conferido e biometria apagada na desativacao`

### Task 9: Front — tipos, API e modo demo

**Files:**
- Modify: `frontend/src/api/tipos.ts`, `frontend/src/api/demo.ts`
- Create: `frontend/src/rosto.ts`, `frontend/testes/rosto.test.ts`

**Interfaces:**
- Produces (TypeScript):
  - `type StatusIdentidade = 'NENHUMA' | 'APROVADA' | 'EM_REVISAO' | 'RECUSADA'`; `interface SituacaoIdentidade { status; motivoRecusa: string | null; enviadaEm: string | null; decididaEm: string | null }`; `interface ConferenciaSaida { aprovada; falhaTecnica; tentativasRestantes }`; `interface SituacaoSaida { exigida; conferida; falhou; tentativasRestantes }`; `interface IdentidadePendente { id; motoristaId; nomeMotorista; similaridade; confiancaVida; enviadaEm }`; `Frete.exigirRostoNaSaida: boolean`; `PerfilMotorista.rostoConferido: boolean` e `rostoConferidoEm: string | null`.
  - `rosto.ts`: `textoSituacao(s: StatusIdentidade): string` ("Rosto conferido", "Em revisão", "Recusado", "Rosto não conferido") e `ehIdentidadeNecessaria(falha: unknown): boolean` (lê `codigo` do `ErroApi`).
  - `demo.ts`: rotas da Tasks 4 a 8. A identidade do motorista demo começa `NENHUMA`; um frete demo nasce com `exigirRostoNaSaida: true`; a conferência demo aprova na 2ª tentativa, para mostrar as duas telas.

- [ ] **Step 1: Write the failing test** `testes/rosto.test.ts`: os quatro textos de `textoSituacao` e `ehIdentidadeNecessaria` verdadeiro só para `codigo: 'IDENTIDADE_NECESSARIA'`.
- [ ] **Step 2: Run** `cd frontend && npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd frontend && npm test && npm run build && npm run lint`. Expected: tudo verde.
- [ ] **Step 5: Commit** `feat(front): tipos, chamadas e modo demo da verificacao facial`

### Task 10: Front — câmera e cadastro facial no Perfil

**Files:**
- Create: `frontend/src/camera.ts`, `frontend/src/components/CameraSelfie.tsx`, `frontend/src/components/ConferirRosto.tsx`, `frontend/testes/camera.test.ts`
- Modify: `frontend/src/pages/motorista/Perfil.tsx` (cartão na seção de documentos, com âncora `#rosto`), `FreteMotorista.tsx` (erro `IDENTIDADE_NECESSARIA` vira aviso com link para `/motorista/perfil#rosto`)

**Interfaces:**
- Produces:
  - `camera.ts`: `abrirCameraFrontal(video: HTMLVideoElement): Promise<MediaStream>` (`facingMode: 'user'`), `capturarQuadros(video: HTMLVideoElement, quantidade = 3, intervaloMs = 300): Promise<Blob[]>` (JPEG 0,85, lado maior 720 px), `pararCamera(stream: MediaStream): void`, `mensagemErroCamera(nome: string): string` (`NotAllowedError` → "Libere a câmera nas configurações do navegador para tirar a selfie.", `NotFoundError`/`OverconstrainedError` → "Este aparelho não tem câmera frontal disponível. Use outro celular.", demais → "Não deu para abrir a câmera. Tente de novo.").
  - `<CameraSelfie onPronto={(quadros: Blob[]) => void} onCancelar={() => void} enviando={boolean} />`: vídeo com moldura oval e o botão "Tirar selfie". Não tem `<input type=file>`, e por isso não há galeria.
  - `<ConferirRosto motoristaId={string} />`: lê `GET .../identidade` e mostra os passos aviso de privacidade (link para `/privacidade`) → foto da CNH (`prepararFoto`) → `CameraSelfie` → resultado.

- [ ] **Step 1: Write the failing test** `testes/camera.test.ts`: os três textos de `mensagemErroCamera` (Review Focus 5).
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test && npm run build && npm run lint`, depois `npm run demo` e percorrer Perfil → Conferir meu rosto no navegador. Expected: verde, e o fluxo chega em "Rosto conferido".
- [ ] **Step 5: Commit** `feat(front): motorista confere o rosto no perfil com a camera frontal`

### Task 11: Front — marcação, selo e saída com selfie

**Files:**
- Create: `frontend/src/components/LiberarSaida.tsx`
- Modify: `pages/empresa/PublicarFrete.tsx` (publicar e `EditarFrete`; caixa desabilitada se `status !== 'PUBLICADO'`), `pages/cliente/PedirFrete.tsx`, `components/CardFrete.tsx` (selo "Pede rosto na saída"), `pages/motorista/FreteMotorista.tsx` (selo e "Carreguei, iniciar viagem" → `CameraSelfie` → `POST conferencia-facial` → `POST inicio`), `pages/contratante/DetalheFrete.tsx`, `pages/cliente/FreteCliente.tsx` (montam `LiberarSaida`)

**Interfaces:**
- Consumes: `CameraSelfie`, tipos da Task 9.
- Produces: `<LiberarSaida frete={Frete} />`. Lê `GET conferencia-facial`. Com `falhou && status === 'ACEITO'`, mostra "A conferência do rosto de {motorista} não bateu.", o botão "Ver CNH" (`POST /api/motoristas/{id}/identidade/cnh/link`, que abre o link) e o botão "Liberar saída", só habilitado com a caixa "Conferi o motorista pessoalmente com a CNH" marcada. Com `conferida`, mostra "Rosto conferido na saída".

- [ ] **Step 1: Implement** (só tela; as regras já têm teste no backend e no demo).
- [ ] **Step 2: Run** `npm run build && npm run lint && npm test`, depois `npm run demo`: publicar com a caixa, ver o selo na busca, iniciar viagem com falha e depois com sucesso, e liberar como contratante. Expected: verde, e os quatro caminhos aparecem.
- [ ] **Step 3: Commit** `feat(front): marcacao de rosto na saida, selo no frete e liberacao pelo contratante`

### Task 12: Front — fila do admin e privacidade

**Files:**
- Create: `frontend/src/pages/admin/IdentidadesAdmin.tsx`
- Modify: `frontend/src/App.tsx` (rota `/admin/rostos`), `frontend/src/components/Layouts.tsx` (link "Rostos" no topo do admin), `frontend/src/pages/Legal.tsx` (seção "Biometria facial": para que serve (prevenção à fraude, LGPD art. 11, II, "g"), o que fica (resultado, nota, data, provedor e o embedding cifrado), o que não fica (a selfie, salvo durante a revisão) e quando é apagado (desativação da conta))

- [ ] **Step 1: Implement**, espelhando `DocumentosAdmin.tsx`: lista, "Ver CNH", "Ver selfie", "Aprovar" e "Recusar" com motivo.
- [ ] **Step 2: Run** `npm run build && npm run lint && npm test`, e no `npm run demo` como admin: aprovar e recusar um item. Expected: verde, e o item sai da fila.
- [ ] **Step 3: Commit** `feat(front): fila de rostos em revisao para o admin e biometria na politica de privacidade`

### Task 13: Documentação e roteiro de requisições

**Files:**
- Modify: `README.md` (endpoints novos nas tabelas, variáveis `FRETAI_ROSTO_PROVEDOR/URL/TOKEN/CHAVE`, serviço `rosto` na tabela do compose, módulo `identidade` na tabela de módulos, pendências: licença do EdgeFace (WebFace260M) antes de produção, modelo de WhatsApp `SAIDA_NAO_CONFERIDA`, calibrar limiares com fotos reais de CNH, Datavalid no cadastro como próximo passo), `requisicoes/fluxo-completo.http` (cadastro facial antes da proposta, usando `requisicoes/arquivos/foto.png`)

- [ ] **Step 1: Write.**
- [ ] **Step 2: Run** `JAVA_HOME=... ./mvnw.cmd -q verify` e `cd frontend && npm run build && npm test`. Expected: tudo verde.
- [ ] **Step 3: Commit** `docs: verificacao facial no readme e no roteiro de requisicoes`

---

**Orçamento de commits:** 1 (este plano) + 13 tarefas = 14. Sobram 6 para correções no meio do caminho.

**Fora do alcance desta máquina:** sem Python e sem Docker instalados, a Task 1 não roda aqui (pytest e imagem), e o teste de ponta a ponta com o uniface de verdade também não. A calibração dos limiares com fotos reais de CNH fica para quando houver o serviço no ar, e é pendência registrada no README.

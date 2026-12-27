# Fretaí

**O Fretaí resolve o calote no frete.**

O caminhoneiro autônomo aceita uma carga confiando na palavra de quem a oferece. Recebe parte na saída, e o saldo fica para depois da entrega. É nesse depois que o calote acontece: o saldo atrasa, encolhe ou nunca chega. Do outro lado, a empresa não sabe se o motorista é quem diz ser e se a carga chegou inteira.

O Fretaí liga empresas que têm carga a caminhoneiros autônomos e tira a confiança cega do meio:

- **O dinheiro existe antes de a carga sair.** No aceite, a empresa paga por Pix e o valor fica retido no provedor de pagamento (PSP). O motorista vê `RETIDO` antes de carregar.
- **Adiantamento na saída, saldo na entrega comprovada.** O PSP libera a parte combinada quando a carga sai. O resto sai quando o canhoto digital é aceito e ninguém contesta no prazo.
- **Canhoto digital.** Foto, assinatura do recebedor e GPS conferido contra o endereço de entrega. Quem recebeu ganha um código para contestar.
- **Preço justo e golpe à vista.** O piso mínimo da ANTT (Lei 13.703/2018) aparece em todo frete. A API avisa quando a oferta está abaixo dele ou muito acima da média de rotas parecidas, o golpe do "fretão".
- **Reputação dos dois lados.** Notas depois da entrega, % de saldos pagos em dia da empresa e documentos verificados do motorista.
- **Documentos sem WhatsApp.** CNH e CRLV ficam no sistema. A empresa só os vê depois de aceitar aquele motorista, por link que expira, e cada acesso fica registrado.
- **Quem dirige é o dono da conta.** No cadastro, uma selfie com prova de vida é comparada com a foto da CNH, e um administrador confere se a CNH é a da conta. Sem isso o motorista não negocia. Nos fretes em que o contratante pede, a selfie se repete na saída da carga. Se não bater, o contratante confere a CNH ali mesmo e libera. A selfie do cadastro é apagada depois da conferência, e a da saída não fica guardada.

O Fretaí nunca guarda dinheiro: só orquestra o PSP.

O fluxo original, de cliente pessoa física que pede um frete pontual, continua funcionando lado a lado com o marketplace de empresas.

## Como rodar

Requisitos: Docker. Para desenvolver fora do contêiner, também JDK 21 ou superior.

```bash
git clone https://github.com/celoramos/Fretai.git
cd Fretai
docker compose up --build
```

Isso sobe quatro serviços:

| Serviço | Endereço | O que é |
|---|---|---|
| `app` | http://localhost:8080 | a API; Swagger em `/swagger-ui.html` (só nos profiles `dev` e `test`) |
| `postgres` | localhost:5432 | PostgreSQL 17 com PostGIS |
| `minio` | http://localhost:9001 | armazenamento de documentos compatível com S3 (console) |
| `rosto` | localhost:8090 | conferência facial ([`servicos/rosto`](servicos/rosto/README.md), uniface); só a API fala com ele |

As portas abrem só para a sua máquina (`127.0.0.1`).

Para desenvolver pelo IDE, suba só os serviços e rode a aplicação pelo Maven:

```bash
docker compose up -d postgres minio rosto
.\mvnw.cmd spring-boot:run        # Windows
```

O `spring-boot:run` e o compose sobem no profile `dev`. Fora do compose, a aplicação usa o disco local (`./dados/arquivos`) para documentos, o PSP falso e o verificador facial falso (aprova todo rosto), sem precisar de nenhuma chave. No IntelliJ, ponha `dev` em *Active profiles* da configuração de execução.

### Front-end

O compose não sobe o front. Ele fica em [`frontend/`](frontend/README.md) e precisa de Node.js:

```bash
cd frontend
npm install
npm run dev    # http://localhost:5173, falando com a API em http://localhost:8080
npm run demo   # sem a API: dados de exemplo em memória, senha demo123
```

No `npm run dev`, o Vite repassa `/api` para a API, então o backend não precisa de CORS. Os usuários do modo demo e o login com Google estão no [README do front](frontend/README.md).

O arquivo [`requisicoes/fluxo-completo.http`](requisicoes/fluxo-completo.http) percorre o fluxo inteiro, do cadastro da empresa até a avaliação, passando pelo pagamento retido e pelo saldo liberado. Abra no IntelliJ e rode em ordem.

### Configuração

Nada de segredo no código: tudo sensível vem de variável de ambiente. O modelo completo está em [`application-example.yml`](application-example.yml).

| Variável | Para quê | Sem ela |
|---|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | banco | valores do `docker-compose.yml` |
| `FRETAI_JWT_SEGREDO` | assinatura dos tokens (32+ bytes) | segredo aleatório a cada subida |
| `FRETAI_DADOS_CHAVE` | cifra CPF e chave Pix no banco (base64 de 32 bytes: `openssl rand -base64 32`). **Guarde uma cópia longe do backup do banco e não troque**: sem ela, esses dados não voltam | em `dev`, uma chave fixa do código, que não protege nada |
| `FRETAI_GOOGLE_CLIENT_ID` | login e cadastro com Google (ID do cliente OAuth, tipo Aplicativo da Web) | `/api/auth/google` responde 422 |
| `FRETAI_CAPTCHA_SEGREDO` | verificação contra robôs (Cloudflare Turnstile) ao criar conta e ao pedir senha nova; ligue antes no app ([como](frontend/README.md#verificação-contra-robôs)) | desligada: só o limite por IP segura o cadastro em massa |
| `FRETAI_ADMIN_EMAIL`, `_SENHA`, `_CPF` | primeiro administrador | nenhum administrador |
| `FRETAI_PROXY` | de onde vem o IP de quem chama, usado nos limites de tentativas: `native` lê o `X-Forwarded-For` de um proxy em rede privada; `none` ignora o cabeçalho, para a API exposta sem proxy | `native` |
| `FRETAI_SENHA_CONFERIR_VAZAMENTO` | recusa senha que já vazou, consultando o Have I Been Pwned (vão só os 5 primeiros caracteres do hash; fora do ar, a senha passa) | `true` |
| `FRETAI_URL_FRONT` | endereço do app; os links do e-mail apontam para `{url}/nova-senha` e `{url}/confirmar-email` | `http://localhost:5173` |
| `FRETAI_EMAIL_HABILITADO`, `FRETAI_EMAIL_REMETENTE` | envio dos links de senha nova e de confirmar o e-mail; o remetente tem de ser um que o SMTP aceita | os links saem só no log: em produção, ninguém recupera a senha nem confirma o cadastro |
| `FRETAI_EXIGIR_EMAIL_CONFIRMADO` | pedir, publicar, propor e aceitar frete só com o e-mail do cadastro confirmado | `true`; com `false`, a conta nova negocia sem abrir o link |
| `FRETAI_EXIGIR_APROVACAO_EMPRESA` | empresa nova só publica depois que um administrador confere o cadastro | `true`; com `false`, a empresa nasce aprovada |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | servidor SMTP (STARTTLS na 587, timeout de 5 s) | — |
| `FRETAI_ARQUIVOS_PROVEDOR` | `local` ou `s3` | `local` |
| `FRETAI_ARQUIVOS_SEGREDO` | assinatura dos links de arquivo do provedor `local` | segredo aleatório a cada subida: os links caem ao reiniciar |
| `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET` | S3/MinIO | — |
| `ASAAS_CHAVE`, `ASAAS_WEBHOOK_TOKEN` | PSP Asaas, com o profile `asaas` | PSP falso |
| `ASAAS_URL`, `ASAAS_PRODUCAO_LIBERADA` | endereço da API do Asaas; fora do sandbox, a aplicação só sobe com a liberação em `true` ([como](deploy/README.md#dinheiro-de-verdade)) | o sandbox |
| `FRETAI_TAXA_EMPRESA`, `FRETAI_TAXA_PESSOA_FISICA` | taxa do Fretaí em % do valor do frete (`2.5` = 2,5%), somada ao Pix de quem contrata | não cobra, e os Termos dizem que falta decidir |
| `FRETAI_FAKE_WEBHOOK_TOKEN` | token do webhook do PSP falso | `fake-dev` (veja o aviso abaixo) |
| `FRETAI_BLOQUEAR_ABAIXO_PISO` | frete de empresa abaixo do piso ANTT não publica, não recebe proposta e não fecha | `true`; com `false`, só avisa |
| `FRETAI_EXIGIR_HABILITACAO_ANTT` | frete de empresa só fecha com motorista habilitado (RNTRC, seguros RCTR-C/RC-DC/RC-V, CNH, CRLV, categoria, enquadramento fiscal, Pix e rosto) | `true`; com `false`, o checklist só informa |
| `FRETAI_ESTADIA_VALOR_TONELADA_HORA` | valor da estadia por tonelada de capacidade por hora ou fração, depois de 5 h na coleta ou na entrega (Lei 11.442/2007, art. 11). A ANTT corrige pelo INPC todo abril | `2.50` (Nota Técnica SUROC 4102/2026) |
| `FRETAI_SUPORTE_TELEFONE` | WhatsApp do plantão que recebe cada ocorrência na estrada | vazio (só a fila em `/admin/ocorrencias`) |
| `FRETAI_LOG_FORMATO` | log estruturado no console, uma linha JSON por evento com o `requestId` | vazio (texto); em produção, `ecs` |
| `FRETAI_ESTADIA_RAIO_KM` | distância máxima do endereço para o motorista marcar a chegada pelo GPS | `1.0` |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp Cloud API, com `fretai.whatsapp.habilitado=true` | notificações no log |
| `FRETAI_JANELA_CONTESTACAO` | prazo para contestar a entrega | 24 h |
| `GRAPHHOPPER_CHAVE` | distância de estrada | linha reta × 1,3 |
| `FRETAI_ROSTO_PROVEDOR` | `fake` ou `uniface` (o serviço de rosto) | `fake`: aprova todo rosto, só para desenvolver |
| `FRETAI_ROSTO_URL`, `FRETAI_ROSTO_TOKEN` | endereço do serviço de rosto e o token que ele exige | `http://localhost:8090`, sem token |
| `FRETAI_ROSTO_CHAVE` | cifra o rosto do cadastro (base64 de 32 bytes: `openssl rand -base64 32`) | chave aleatória a cada subida: todo motorista refaz o cadastro facial |

Outros números de negócio ficam em `application.yml`, como o raio do canhoto, o fator de suspeita do "fretão" e o raio do frete de retorno.

> **Fora dos profiles `dev` e `test`, a aplicação só sobe com a configuração de produção completa.** Os substitutos de desenvolvimento (o PSP falso, cujo webhook aceita o token `fake-dev` do código; o verificador facial que aprova todo rosto; o link de senha nova no log) só existem em `dev` e `test`. Sem profile, a subida para e lista o que falta (`ValidadorConfiguracaoProducao`):
>
> - o profile `asaas`, com `ASAAS_WEBHOOK_TOKEN` de 32 caracteres ou mais;
> - `FRETAI_ROSTO_PROVEDOR=uniface`, `FRETAI_ROSTO_TOKEN` e `FRETAI_ROSTO_CHAVE` (base64 de exatamente 32 bytes);
> - `FRETAI_DADOS_CHAVE` (base64 de exatamente 32 bytes);
> - `FRETAI_EMAIL_HABILITADO=true`;
> - `FRETAI_JWT_SEGREDO`, com 32 bytes ou mais;
> - `FRETAI_ARQUIVOS_SEGREDO` (32 bytes ou mais) e `FRETAI_URL_PUBLICA` em https, no provedor `local`;
> - `FRETAI_URL_FRONT` em https;
> - `DB_PASSWORD` diferente da padrão.
>
> Antes, uma variável esquecida fazia o sistema cair calado no modo de desenvolvimento.

## Arquitetura

Um único serviço Spring Boot (Java 21, Spring Boot 4.2), dividido em módulos por assunto. Cada módulo tem as mesmas quatro camadas, e o `ArquiteturaTest` (ArchUnit) confere a cada build que nenhuma camada invade a outra e que não há ciclo entre módulos.

```mermaid
flowchart LR
    subgraph Clientes
        APP[App do motorista / painel da empresa]
        PSP_EXT[PSP: Asaas]
    end

    subgraph Fretai["Fretaí (Spring Boot)"]
        direction TB
        API["api<br/>controllers REST, DTOs"]
        APPL["application<br/>casos de uso, autorização"]
        DOM["domain<br/>entidades, regras, portas"]
        INFRA["infra<br/>JWT, PostGIS, S3, PSP, WhatsApp"]
        API --> APPL --> DOM
        INFRA -. implementa .-> DOM
    end

    subgraph Dados
        PG[(PostgreSQL + PostGIS)]
        S3[(MinIO / S3)]
    end

    subgraph Externos
        VIACEP[ViaCEP / BrasilAPI]
        NOMI[Nominatim]
        GH[GraphHopper]
        WA[WhatsApp Cloud API]
    end

    APP -->|HTTPS + JWT| API
    PSP_EXT -->|webhook| API
    INFRA --> PG
    INFRA --> S3
    INFRA --> PSP_EXT
    INFRA --> VIACEP
    INFRA --> NOMI
    INFRA --> GH
    INFRA --> WA
```

| Camada | Contém | Pode depender de |
|---|---|---|
| `domain` | entidades, regras de negócio, interfaces de repositório e de serviços externos | só de outro `domain` e de `shared` |
| `application` | casos de uso (services), DTOs e checagem de dono do recurso | `domain` |
| `api` | controllers REST | `application` e `domain` |
| `infra` | integrações externas e configuração técnica | `domain` |

| Módulo | Assunto |
|---|---|
| `auth` | login, JWT, refresh token, limite de tentativas |
| `usuario` | pessoas: cliente, motorista, administrador |
| `empresa` | empresas (embarcador e agenciador) e consulta de CNPJ |
| `veiculo` | caminhões do motorista |
| `frete` | frete, propostas, máquina de estados, busca por raio, frete de retorno |
| `precificacao` | piso ANTT, custo da viagem, alertas de preço |
| `reputacao` | avaliações e perfis públicos |
| `arquivo` | armazenamento com link assinado (local ou S3) |
| `documento` | CNH, CRLV e comprovantes, com registro de acesso |
| `identidade` | cadastro facial, selfie da saída, liberação pelo contratante e fila de revisão |
| `pagamento` | cobrança, retenção, adiantamento, saldo, estorno, webhooks |
| `entrega` | canhoto digital e contestação |
| `notificacao` | avisos por log ou WhatsApp |
| `endereco`, `rota`, `calendario` | CEP, geocodificação, distância, feriados |
| `shared` | erros, papéis, usuário logado |

Os módulos conversam por eventos do Spring quando um não deve conhecer o outro. O frete publica `TransporteIniciado`; o pagamento escuta e manda o PSP liberar o adiantamento. O frete não sabe que pagamento existe.

## Ciclo de vida do frete

```mermaid
stateDiagram-v2
    [*] --> PUBLICADO
    PUBLICADO --> PROPOSTA_ENVIADA: primeira proposta
    PROPOSTA_ENVIADA --> PUBLICADO: todas recusadas ou retiradas
    PROPOSTA_ENVIADA --> ACEITO: proposta aceita
    ACEITO --> EM_TRANSITO: carga saiu (adiantamento liberado; no frete que pede, só com a selfie conferida ou liberada pelo contratante)
    EM_TRANSITO --> ENTREGUE: canhoto digital
    ENTREGUE --> PAGO: saldo liberado após a janela de contestação
    PAGO --> ENTREGUE: o Pix do saldo falhou no banco do motorista
    PUBLICADO --> CANCELADO
    PROPOSTA_ENVIADA --> CANCELADO
    ACEITO --> CANCELADO: estorna o pagamento
    PAGO --> [*]
    CANCELADO --> [*]
```

As transições estão numa tabela só (`MaquinaEstadosFrete`), e o `MaquinaEstadosFreteTest` confere a tabela inteira, par a par. O status só muda por métodos da entidade `Frete`, e cada mudança grava um `EventoFrete` com de onde, para onde, quem e quando: é a trilha de auditoria de `GET /api/fretes/{id}/eventos`.

Depois que a carga sai não há cancelamento: problema na entrega é contestação, que bloqueia o saldo até um administrador decidir.

O pagamento tem o seu próprio ciclo: `PENDENTE → RETIDO → ADIANTAMENTO_LIBERADO → LIBERADO`, ou `ESTORNADO` se o frete for cancelado antes da saída.

A estadia (tempo parado além de 5 h na coleta ou na entrega, Lei 11.442/2007) só tem valor fechado depois da entrega, quando o Pix do frete já foi pago, ou quando quem contratou cancela com o motorista já parado na coleta. O valor fica gravado em `frete.estadia_a_pagar`. Por isso é outra cobrança do mesmo frete, com `finalidade = ESTADIA`: quem contratou gera e paga (`PENDENTE → RETIDO`), e o valor inteiro vai na hora para o motorista (`LIBERADO`). Ela não segura o saldo do frete, e a contestação da entrega não segura a estadia. Quem deve estadia não publica outro frete (422 "Estadia em aberto") até o Pix cair. Se é o motorista que desiste, ou um administrador que cancela, ninguém deve nada.

## Endpoints

Todos exigem `Authorization: Bearer <accessToken>`, exceto os marcados como públicos. Erros seguem o formato ProblemDetail (RFC 9457).

**Autenticação**

| Método | Caminho | O que faz |
|---|---|---|
| POST | `/api/auth/login` | público; devolve o access token (15 min) e grava o refresh token num cookie `httpOnly`, que o JavaScript não lê |
| POST | `/api/auth/google` | público; entra com o ID token do botão do Google (404 CADASTRO_NECESSARIO se não tem conta) |
| POST | `/api/auth/refresh` | público; pelo cookie, devolve outro access token e troca o cookie |
| POST | `/api/auth/logout` | público; encerra a sessão do cookie e o apaga |
| GET | `/api/auth/eu` | quem está logado, com nome, e-mail, se o e-mail está confirmado e se a conta tem senha |
| POST | `/api/auth/senha/link` | público; manda ao e-mail um link de senha nova (uso único, prazo curto) |
| POST | `/api/auth/senha/nova` | público; troca a senha com o token do link, que também confirma o e-mail |
| POST | `/api/auth/email/link` | manda de novo o link que confirma o e-mail de quem está logado (vale 2 dias; 5 pedidos por conta na janela do limite) |
| POST | `/api/auth/email/confirmacao` | público; confirma o e-mail com o token do link |
| POST | `/api/conta/encerramento` | fecha a própria conta, com a senha ou o Google; 422 com o motivo se há frete, estadia ou Pix em aberto |
| GET | `/api/taxa` | a taxa do Fretaí para quem está logado, em %, para o formulário mostrar o total antes de enviar |
| GET | `/api/enderecos/cep/{cep}` | bairro, cidade e UF do CEP, para o formulário mostrar antes de enviar |

**Cadastros**

| Método | Caminho | O que faz |
|---|---|---|
| POST | `/api/clientes` | público; cadastra cliente pessoa física |
| GET / PUT | `/api/clientes/{id}` | cadastro do cliente: leitura e correção de nome e telefone (só o próprio) |
| POST | `/api/empresas` | público; cadastra empresa (razão social lida da Receita) e o responsável |
| GET | `/api/empresas` | administrador; lista empresas ativas, paginado |
| GET / PUT | `/api/empresas/{id}` | detalhe e edição (só a própria empresa) |
| DELETE | `/api/empresas/{id}` | administrador; desativa a empresa |
| GET | `/api/empresas/pendentes` | administrador; fila de cadastros a conferir |
| POST | `/api/empresas/{id}/aprovacao`, `/recusa` | administrador; aprova ou recusa com motivo |
| POST | `/api/empresas/{id}/analise` | a empresa recusada pede outra análise |
| GET | `/api/empresas/{cnpj}` | público; dados de um CNPJ na Receita |
| POST | `/api/motoristas` | público; cadastra motorista |
| GET | `/api/motoristas` | lista motoristas (empresa e admin); telefone e e-mail só vão para o admin |
| GET / PUT | `/api/motoristas/{id}` | detalhe e edição (só o próprio) |
| DELETE | `/api/motoristas/{id}` | administrador; desativa o motorista |
| PATCH | `/api/motoristas/{id}/preferencias` | aceita ou não frete em feriado |
| PUT | `/api/motoristas/{id}/chave-pix` | chave Pix para receber |
| PUT | `/api/motoristas/{id}/base` | base e raio para avisos de frete novo |
| POST / GET | `/api/motoristas/{id}/veiculos` | cadastra e lista caminhões (só o próprio) |
| GET / PUT / DELETE | `/api/motoristas/{id}/veiculos/{veiculoId}` | detalhe, edição e desativação |

**Fretes e negociação**

| Método | Caminho | O que faz |
|---|---|---|
| POST | `/api/fretes` | cliente pessoa física solicita frete |
| GET | `/api/fretes/cliente/{clienteId}` | fretes do cliente pessoa física, paginado (só ele e admin) |
| POST / GET | `/api/fretes/empresa/{empresaId}` | empresa publica frete (422 se deve estadia) / lista os seus |
| GET | `/api/fretes?status=PUBLICADO` | lista por status, paginado |
| GET | `/api/fretes/busca` | busca por raio: origem (lat/lng ou CEP), raio, destino, veículo, carroceria, filtros SIM/NAO/AMBOS |
| GET / PUT | `/api/fretes/{id}` | detalhe (com piso ANTT e alertas) / edição pela empresa antes de propostas |
| GET | `/api/fretes/{id}/eventos` | trilha de auditoria |
| POST / GET | `/api/fretes/{id}/fotos` | fotos da carga do pedido do cliente (até 5, JPEG ou PNG, antes de fechar) / lista |
| GET | `/api/fretes/{id}/contato` | nome e telefone do outro lado, só depois do aceite e enquanto o frete anda |
| GET | `/api/fretes/{id}/retorno` | sugestões de frete de volta para o motorista |
| POST / GET | `/api/fretes/{id}/propostas` | envia proposta / lista (motorista vê só as dele) |
| GET | `/api/propostas/minhas` | propostas do motorista logado |
| POST | `/api/propostas/{id}/aceite`, `/recusa`, `/retirada` | responde ou retira |
| POST | `/api/fretes/{id}/aceite` | aceite direto pelo valor anunciado |
| POST | `/api/fretes/{id}/inicio`, `/conclusao`, `/cancelamento` | transições; `/inicio` exige o Pix confirmado; `/conclusao` só vale no frete sem cobrança (com pagamento retido, a entrega se confirma pelo canhoto, que libera o saldo) |

**Preço**

| Método | Caminho | O que faz |
|---|---|---|
| POST | `/api/calculadora/frete` | custo da viagem (diesel, pedágio, outros), piso e margem |
| GET | `/api/piso-antt` | tabela de coeficientes em uso |
| GET / PUT | `/api/piso-antt/{tipoCarga}/{eixos}` | consulta / atualiza um coeficiente (admin) |

**Pagamento, entrega e documentos**

| Método | Caminho | O que faz |
|---|---|---|
| POST / GET | `/api/fretes/{id}/pagamento` | gera a cobrança Pix / consulta o pagamento |
| POST / GET | `/api/fretes/{id}/estadia/pagamento` | depois da entrega ou do cancelamento, gera o Pix do tempo parado (quem contratou) / consulta (também o motorista) |
| POST | `/api/webhooks/pagamentos` | público; webhook do PSP (token no cabeçalho) |
| GET | `/api/admin/repasses/parados` | fila do admin: Pix que falharam três vezes, do mais antigo |
| POST | `/api/admin/repasses/{id}/reenvio` | admin manda sair de novo, para a chave Pix atual do motorista |
| POST / GET | `/api/fretes/{id}/canhoto` | registra o canhoto (multipart) / consulta |
| POST | `/api/fretes/{id}/canhoto/contestacao` | contratante contesta a entrega |
| POST | `/api/canhotos/contestacao` | público; recebedor contesta com o código |
| GET | `/api/canhotos/contestacoes` | fila do admin: contestações sem decisão, da mais antiga |
| POST | `/api/fretes/{id}/canhoto/resolucao` | admin resolve a contestação; se ela procede, diz quanto do saldo vai para o motorista (`valorMotorista`) e o resto volta para quem contratou |
| POST / GET | `/api/fretes/{id}/documentos` | motorista envia (multipart) / lista o que cada um pode ver |
| POST | `/api/documentos/{id}/link` | link temporário; registra o acesso |
| GET | `/api/documentos/{id}/acessos` | quem abriu o documento (dono e admin) |
| GET | `/api/documentos/pendentes` | fila do admin: nem verificados nem recusados, do mais antigo |
| POST | `/api/documentos/{id}/verificacao` | admin marca como verificado |
| POST | `/api/documentos/{id}/recusa` | admin recusa com motivo; sai da fila, o motorista lê o motivo e a empresa não vê o arquivo |
| GET | `/api/arquivos/{token}` | público; baixa pelo link assinado (armazenamento local) |

**Conferência facial**

| Método | Caminho | O que faz |
|---|---|---|
| POST / GET | `/api/motoristas/{id}/identidade` | motorista envia a foto da CNH e três quadros da selfie (multipart) / situação: NENHUMA, APROVADA, EM_REVISAO ou RECUSADA |
| POST | `/api/motoristas/{id}/identidade/cnh/link` | link temporário da CNH do cadastro facial: o próprio motorista, o admin e o contratante de um frete fechado com ele; registra o acesso |
| POST / GET | `/api/fretes/{id}/conferencia-facial` | selfie da saída, só no frete marcado (três quadros; até 3 tentativas em 10 min) / situação para o motorista e o contratante |
| POST | `/api/fretes/{id}/saida/liberacao` | o contratante libera a saída depois de uma selfie que não bateu; a viagem começa em nome dele |
| GET | `/api/identidades/pendentes` | fila do admin, do mais antigo: todo cadastro facial, com o nome e o CPF mascarado da conta e se o rosto bateu |
| POST | `/api/identidades/{id}/aprovacao`, `/recusa`, `/selfie/link` | admin aprova, recusa com motivo ou abre a selfie em revisão |

**Reputação e utilidades**

| Método | Caminho | O que faz |
|---|---|---|
| POST / GET | `/api/fretes/{id}/avaliacoes` | avalia o outro lado depois da entrega / lista |
| GET | `/api/empresas/{id}/perfil` | média, fretes, % de saldos pagos em dia |
| GET | `/api/motoristas/{id}/perfil` | média, fretes concluídos, documentos verificados |
| GET | `/api/empresas/{id}/avaliacoes`, `/api/motoristas/{id}/avaliacoes` | avaliações recebidas |
| GET | `/api/feriados/{ano}`, `/api/calendario/verificacao` | públicos; feriados nacionais |

| Status | Quando |
|---|---|
| 400 | campo inválido (a resposta traz `erros` por campo), JSON ilegível, id ou status em formato inválido, ordenação por campo inexistente |
| 401 | sem token, token inválido, login errado, webhook sem token válido |
| 403 | recurso de outra pessoa ou papel sem permissão |
| 404 | não existe (ou link de arquivo inválido/expirado) |
| 409 | duplicado, transição de status inválida, edição concorrente |
| 422 | regra de negócio: CEP inexistente, veículo incompatível ou que não leva o peso (utilitário até 700 kg, van até 1,5 t), GPS longe do destino, arquivo em formato não aceito; com `codigo: "IDENTIDADE_NECESSARIA"`, motorista sem rosto conferido tentando negociar |
| 429 | muitas tentativas: login errado, ou pedidos demais do mesmo IP nas rotas abertas (com `Retry-After`) |
| 500 | erro que ninguém previu: mesmo formato, sem detalhe interno (o detalhe vai para o log) |
| 503 | serviço externo fora do ar |

## Decisões técnicas

**Dois tipos de contratante, uma tabela de frete.** Um frete pertence a um cliente (pessoa física) ou a uma empresa, nunca aos dois, e um `CHECK` no banco garante isso. Assim o fluxo original não quebrou e o marketplace reusa endereço, rota, feriado e a máquina de estados.

**PostGIS sem ensinar geometria ao Hibernate.** As colunas `geography(Point)` são geradas pelo próprio PostgreSQL a partir de latitude e longitude (`GENERATED ALWAYS AS ... STORED`). O Java grava números; a busca por raio é SQL nativo (`ST_DWithin` + `ST_Distance`) atrás da interface `BuscaFretes`, com índices GIST. Migrations exclusivas do Postgres ficam em `db/vendor/postgresql`, e o H2 dos testes roda as demais.

**Toda integração atrás de interface, com uma implementação local.** PSP (`FakeGatewayPagamento` / `AsaasGatewayPagamento`), arquivos (`LocalArmazenamentoArquivos` / `S3ArmazenamentoArquivos`) e notificação (`LogNotificador` / `WhatsAppCloudNotificador`). O padrão sempre é a versão local: o projeto roda e testa sem nenhuma chave.

**Consulta externa guardada com prazo e com teto.** CEP e ponto no mapa ficam 30 dias em cache, feriados 7, CNPJ um dia (a situação cadastral muda), e cada cache tem um número máximo de entradas (Caffeine). A consulta de CNPJ é pública: sem teto, um CNPJ diferente por requisição encheria a memória.

**A produção do Asaas só liga com liberação.** Com o profile `asaas`, a aplicação fala com o sandbox e se recusa a iniciar com outro endereço, a não ser com `ASAAS_PRODUCAO_LIBERADA=true` e num banco sem pagamento de teste: o repasse automático mandaria Pix de verdade por um dinheiro que ninguém pagou. No cancelamento, quem diz em que pé a cobrança está é o Asaas: a que ainda não foi paga é excluída (ele não estorna o que não recebeu), a paga é devolvida, e a que já foi devolvida numa tentativa anterior fica como está.

**Escrow: honestidade sobre o limite.** Nesta versão, com o Asaas, o valor fica na conta da plataforma no PSP e sai por transferência Pix. Para custódia de verdade em produção, em que a plataforma não detém o dinheiro nem contabilmente, é preciso usar subcontas com split ou a conta escrow do PSP. Isso exige contrato com o PSP e não foi implementado.

**A taxa é de quem contrata, e o motorista recebe o combinado inteiro.** O percentual é gravado no frete quando ele é publicado ou editado, então mudar a configuração não muda o que já está combinado. A taxa é somada ao valor na mesma cobrança. Tirá-la do motorista poderia deixá-lo abaixo do piso da ANTT. Ela volta quando o frete é cancelado antes da saída ou quando a contestação devolve o valor inteiro; numa devolução parcial, não. A estadia não tem taxa: é indenização.

**Webhooks idempotentes.** O id do evento do PSP é chave primária de `webhook_recebido` e é gravado antes de qualquer efeito. Reenvio vira no-op, e dois reenvios simultâneos esbarram na chave. O token é comparado em tempo constante. O aviso de pago só garante o frete se o valor cobrir o combinado; se não cobrir, a cobrança segue pendente e o caso vai para o log.

**Cada Pix ao motorista sai uma vez.** O Pix pode sair e o Fretaí não ficar sabendo: a resposta se perde, o banco recusa a gravação, a aplicação cai. Por isso a intenção é gravada em `repasse` antes de chamar o PSP, e o id dela vai como referência da transferência. Quem retoma um envio espera 2 minutos, pergunta ao PSP se aquela referência já saiu e só então manda. A chamada ao PSP fica fora de transação.

**Pix aceito não é Pix entregue.** O PSP aceita a transferência e só depois avisa, pelo webhook, se ela chegou. Se falhou, a parcela volta a ficar pendente, o frete que estava PAGO volta para ENTREGUE e o job manda outro Pix, com outra referência. Depois de três falhas ele para: o Pix entra na fila do administrador, que reenvia, e o motorista é avisado para conferir a chave. No painel do Asaas, o webhook precisa estar inscrito também em `TRANSFER_DONE`, `TRANSFER_FAILED` e `TRANSFER_CANCELLED`.

**Contestação procedente divide o saldo.** O administrador diz quanto vai para o motorista, e o resto volta para quem pagou por estorno parcial da cobrança. A devolução usa a mesma tabela `repasse`, com as mesmas tentativas e a mesma fila de Pix parados. O estorno do Asaas não tem campo de referência, então ela vai no fim da descrição, que volta nas consultas. O webhook precisa estar inscrito também em `PAYMENT_PARTIALLY_REFUNDED` e `PAYMENT_REFUND_DENIED`.

**Reações a eventos nunca derrubam quem as provocou.** Liberar adiantamento, agendar saldo e notificar rodam depois do commit, numa transação programática nova dentro de try/catch. Se o PSP cair na hora da saída, a saída vale e o job de liberação tenta o adiantamento de novo. Se cair na hora do cancelamento, o frete cancela e o mesmo job tenta o estorno até passar, inclusive quando o Pix é pago depois, com a cobrança ainda aberta no PSP. A exceção é a contestação da entrega: ela e o bloqueio do saldo valem juntos, na mesma transação, ou quem contestou recebe o erro. A decisão do administrador e a divisão do saldo também.

**JWT curto, refresh longo e rotativo.** O access token dura 15 min e não é guardado. O refresh token é opaco, guardado só como SHA-256 e trocado a cada uso; se um token já usado reaparecer, todas as sessões do usuário caem (sinal de roubo). Cada access token leva a versão da sessão, conferida a cada pedido: trocar a senha, desativar a conta ou reusar um refresh token muda a versão, e quem estava logado sai na hora, sem esperar os 15 min. Refresh tokens e links de senha vencidos saem do banco por um job (a cada 6 h, `FRETAI_INTERVALO_LIMPEZA_TOKENS`); o revogado que ainda não venceu fica, porque é ele que denuncia o reuso. O login roda BCrypt mesmo para e-mail inexistente, para o tempo de resposta não revelar quem tem conta.

**Autorização em dois níveis.** `@PreAuthorize` nas rotas que levam o id do dono na URL; checagem de dono no service quando o dono é do recurso (ex.: só a empresa que publicou edita o frete).

**Documentos e arquivos.** O formato é reconhecido pelos primeiros bytes, não pela extensão. A chave de armazenamento nunca vem do usuário. Fotos perdem os metadados (GPS, aparelho, hora) antes de ir para o armazenamento. Ninguém baixa direto: pede um link que expira em minutos, e cada link gerado vira um registro de acesso.

**Conferência facial: o serviço mede, a API decide.** O serviço de rosto ([`servicos/rosto`](servicos/rosto/README.md)) roda o uniface no nosso servidor, sem estado: devolve se achou rosto, a prova de vida e o cosseno. Os limiares ficam em `fretai.rosto` (cadastro 0,40, saída 0,50, vida 0,70), e são valores de partida. Rosto que bate prova que a CNH é de quem tirou a selfie, mas não que ela é do dono da conta. Por isso todo cadastro vai para a fila do admin, que compara o nome e o CPF, e a selfie fica guardada só até a decisão. Depois fica o resultado e o embedding, cifrado com AES-GCM, que serve de referência para a selfie da saída e é apagado quando o motorista desativa a conta. Só modelos de uso comercial: RetinaFace, EdgeFace e MiniFASNet V2 (o BlazeFace não alinha o rosto para a comparação; ArcFace e SCRFD têm pesos de uso não comercial). A selfie da saída só existe no frete em que o contratante marcou "exigir rosto na saída", que trava depois da primeira proposta. Se ela falhar, ou o serviço estiver fora do ar, a saída trava, e quem libera é o contratante, que está no pátio. O frete pergunta pela porta `IdentidadeDoMotorista`, sem depender do módulo de identidade.

**Piso ANTT configurável e com fonte.** Os coeficientes ficam no banco, editáveis por administrador, e já vêm com a Tabela A da Portaria SUROC nº 22/2026. Cada linha guarda a fonte; uma linha marcada como exemplo aparece assim na API (`coeficientesDeExemplo: true`). Piso e alertas são gravados no frete como foto do momento e refeitos no aceite com os eixos reais do caminhão.

**Concorrência otimista.** `@Version` no frete e no pagamento: dois aceites ao mesmo tempo, ou webhook e job juntos, e só o primeiro grava. O segundo recebe 409.

## Testes

```bash
.\mvnw.cmd verify
```

São cerca de 660 testes no Java, mais os do serviço de rosto (`python -m pytest servicos/rosto/testes`, com um motor falso) e os do front (`npm test`). Os de domínio e de service usam JUnit 5 e Mockito. Os de integração sobem a aplicação inteira contra um H2 em modo PostgreSQL com as mesmas migrations, passam pela segurança de verdade (login, tokens) e simulam só as integrações externas.

Os testes que precisam de PostGIS de verdade (`PostgresSchemaTest`, `BuscaPorRaioPostgisTest`) usam Testcontainers com a imagem `postgis/postgis` e são pulados quando não há Docker.

O CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) roda tudo isso em cada pull request e em cada push na `main`: o `mvn verify` (com Docker, então os testes do PostGIS rodam), o lint, os testes e o build do front, o `pytest` do serviço de rosto e o build da imagem dele, que baixa os pesos do uniface.

### Pôr no ar

O passo a passo está em [`deploy/`](deploy/README.md): um servidor com Docker roda o site, o app, a API e o banco, com HTTPS e backup.

### Conferir o Asaas no sandbox

A conferência usa o sandbox de verdade: cobrança, Pix ao motorista, devolução de uma parte (a que chega e a que o banco recusa) e cancelamento. Ela não entra no `mvnw verify` nem no CI.

1. Crie uma conta em [sandbox.asaas.com](https://sandbox.asaas.com) e gere uma chave de API em Integrações. É separada da conta de produção, e nenhum valor é real.
2. Ponha a chave no arquivo `.env` da raiz, que o git ignora: `ASAAS_CHAVE=...`
3. Rode `.\mvnw.cmd test "-Dtest=AsaasSandboxConferencia"`.

A saída mostra a resposta do Asaas onde a documentação não é clara. Os webhooks ficam de fora, porque o Asaas precisa de um endereço público para chamar: confira o corpo de `PAYMENT_PARTIALLY_REFUNDED` e `PAYMENT_REFUND_DENIED` nos logs de webhook do painel quando houver um ambiente no ar.

## Convenções

- Toda mudança no banco é um novo arquivo em `db/migration` (ou `db/vendor/postgresql`). Arquivos que já rodaram não são editados.
- Dinheiro e peso são `BigDecimal`, nunca `double`.
- Entidades não são devolvidas pela API: a resposta sempre passa por um DTO, e nenhum DTO de resposta tem senha, CPF ou chave Pix.
- Telefone e e-mail de uma pessoa só saem para ela mesma e para o administrador. O outro lado do frete recebe o telefone por `/api/fretes/{id}/contato`, depois do aceite.
- CPF, CNPJ, telefone e placa são guardados sem máscara.
- Excluir pela API desativa; o histórico continua. Fechar a própria conta também: ela não entra mais, e só o cadastro do rosto é apagado.

## Pendente

- **Tabela da ANTT:** quando sair portaria nova, trocar os coeficientes (`PUT /api/piso-antt/{tipoCarga}/{eixos}`, como administrador).
- **Verificado só em teste local:** as integrações Asaas, WhatsApp e S3/MinIO foram escritas a partir da documentação pública e não rodaram contra os serviços reais. Para o Asaas, a conferência está pronta e falta rodar ([como](#conferir-o-asaas-no-sandbox)). A busca por raio e os avisos por proximidade só rodam com PostGIS; os testes do PostGIS são pulados sem Docker na sua máquina, mas rodam no CI.
- **Custódia real do pagamento** (split/escrow do PSP), como descrito acima. Depende do contrato com o Asaas; até lá, a produção dele fica bloqueada (`ASAAS_PRODUCAO_LIBERADA`).
- **Dados da empresa, prazos de guarda e textos do advogado:** faltam em [`empresa.json`](frontend/src/empresa.json) ([o que é cada um](deploy/README.md#antes-os-dados-da-empresa)).
- **Exclusão no fim do prazo de guarda:** o prazo que a Privacidade prometer ainda precisa ser cumprido à mão. O sistema só apaga sozinho o cadastro do rosto, quando a conta fecha.
- Limites de tentativas (login e por IP) em memória: com mais de uma instância, trocar por Redis.
- **Modelos de mensagem do WhatsApp:** precisam ser criados e aprovados no WhatsApp Manager, com os textos de [`deploy/whatsapp.md`](deploy/whatsapp.md). Até lá, os avisos não chegam.
- **Conferência facial, antes de produção:**
  - checagem jurídica dos pesos: o EdgeFace foi treinado no WebFace260M e o RetinaFace no WIDER FACE, conjuntos com termos de pesquisa;
  - calibrar os limiares de `fretai.rosto` com fotos reais de CNH e selfies;
  - o serviço de rosto passa no CI (testes com motor falso e build da imagem, que carrega os pesos), mas ainda não conferiu uma selfie de verdade;
  - próximo passo de segurança: conferir o cadastro contra a base oficial da CNH (Serpro Datavalid), no lugar da foto que o motorista envia. Ele compara pelo CPF, então a porta `VerificadorFacial` vai precisar receber o CPF no cadastro.
- Interface web: o front em [`frontend/`](frontend/README.md) cobre os quatro papéis (motorista, empresa, cliente pessoa física e administrador) e roda sem a API no modo demo, onde as telas foram testadas.

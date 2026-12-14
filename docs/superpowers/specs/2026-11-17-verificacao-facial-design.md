# Verificação facial dos motoristas — desenho

## Contexto e porquê

O README do Fretaí diz que "a empresa não sabe se o motorista é quem diz ser". Hoje a resposta é a CNH
enviada por frete (`documento.frete_id` obrigatório) e conferida no olho por um admin
(`DocumentoService.verificar`). Isso prova que alguém tem a foto de uma CNH, não que é o dono da CNH quem
está do outro lado. O usuário quer barrar **dois golpes**:

1. **Conta com CNH de outra pessoa**: conferir uma vez, no cadastro.
2. **Outra pessoa pega a carga** (conta emprestada, vendida ou roubada): conferir de novo na saída da
   carga, que é quando o motorista aperta "Carreguei, iniciar viagem" (`FreteService.iniciarTransporte`)
   e o adiantamento é liberado (`TransporteIniciado`). **Isso só acontece nos fretes em que o
   contratante pede**, porque uma selfie em todo frete atrapalha o trabalho do motorista.

Sucesso: a empresa e o cliente veem "rosto conferido" no perfil do motorista e, nos fretes em que
pediram, "rosto conferido na saída". Nenhum motorista honesto fica preso no pátio sem saída, e quem não
foi chamado sai direto, sem selfie.

## Objetivos, fora de escopo, anti-objetivos

- **Objetivos**: selfie com prova de vida comparada com a CNH no cadastro; selfie comparada com o rosto do
  cadastro na saída, nos fretes em que o contratante pede; revisão manual para quem for reprovado; selo no
  perfil e na trilha do frete.
- **Fora de escopo agora**: Datavalid/Serpro (a interface fica pronta para ele entrar depois só no
  cadastro); mudar o envio de documentos por frete; conferência na entrega (canhoto); achar o mesmo rosto
  em várias contas (o uniface tem busca vetorial, fica para depois); filtro "pede rosto na saída" na
  busca de fretes.
- **Anti-objetivos** (seria fracasso mesmo funcionando): motorista honesto travado no pátio sem saída;
  selfie em todo frete; motorista descobrindo no pátio que precisa de selfie; selfie guardada para sempre;
  rosto saindo do nosso servidor; usar pesos de modelo de uso não comercial.
- **Limite aceito**: um frete sem a marcação fica sem proteção contra conta emprestada. Essa troca foi
  escolhida pelo usuário.

## Abordagens consideradas

| Abordagem | Troca | Decisão |
|---|---|---|
| Serpro Datavalid | compara com a base oficial da CNH, prova de vida passiva, sem SDK; exige contrato e o preço não é público | fica para depois, no cadastro |
| unico | pacote completo; SDK obrigatório no front, contrato, preço fechado | descartada |
| AWS Rekognition | dá para contratar sozinho; compara com a CNH enviada e processa fora do Brasil (sem Face Liveness em sa-east-1) | descartada |
| **uniface (self-hosted)** | sem custo por consulta, nada sai do servidor, testa hoje; compara com a CNH **enviada** (CNH falsificada com o rosto do golpista passa, por isso o admin continua conferindo a CNH), prova de vida de um quadro só, e precisa guardar a referência do rosto | **escolhida pelo usuário, nos dois momentos** |

Quando pedir a selfie na saída:

| Opção | Troca | Decisão |
|---|---|---|
| Em todo frete | o mais seguro e previsível, com o maior atrito | descartada: atrapalha o trabalho do motorista |
| Só quando há motivo (pedido do contratante, login novo, sorteio) | mantém a ameaça sobre a conta emprestada com pouco atrito; mais regras | descartada pelo usuário |
| **O contratante decide, por frete** | o mais simples; quem conhece o valor da carga decide, e o motorista sabe antes; o frete sem marcação fica sem proteção | **escolhida pelo usuário** |
| Só no cadastro | nenhum atrito; deixa aberto o golpe da conta emprestada | descartada |

## Decidido pelo usuário

- Conferir no **cadastro**, sempre, e na **saída só quando o contratante marcar "exigir rosto na saída"
  naquele frete**.
- Se a conferência da saída falhar (rosto não bate, luz ruim, serviço fora do ar): **a saída trava e o
  contratante libera na mão**, porque é ele quem está no pátio vendo o motorista. Fica registrado quem
  liberou.
- **uniface** nos dois momentos.

## Desenho

### Serviço de rosto (Python, novo)
- `servicos/rosto/`: FastAPI + `uniface[cpu]`, com Dockerfile próprio e um serviço `rosto` no
  `docker-compose.yml`. Só rede interna, porta 8090 em localhost para desenvolver no IDE. Exige o token
  `FRETAI_ROSTO_TOKEN` no cabeçalho.
- **Sem estado**: não grava nada. Recebe quadros e uma referência (imagem da CNH **ou** embedding) e
  devolve `{rostoEncontrado, vivo, confiancaVida, similaridade, embedding}`.
- **Só modelos de licença comercial**: BlazeFace (Apache-2.0) para detectar, EdgeFace (BSD-3) para
  comparar, MiniFASNet V2 (Apache-2.0) para a prova de vida. ArcFace e SCRFD ficam de fora, porque os
  pesos são de uso não comercial. Os pesos são baixados no build da imagem (o uniface tem cache offline),
  não na primeira chamada. Pendência a registrar no README: o EdgeFace foi treinado no WebFace260M, então
  precisa de checagem jurídica antes de produção.

### Backend Java: módulo novo `identidade` (api / application / domain / infra)
- **Porta** `VerificadorFacial` (domain), com duas implementações, no mesmo padrão do PSP:
  `FakeVerificadorFacial` (padrão; aprova, ou reprova se configurado, para testar) e
  `UnifaceVerificadorFacial` (infra, cliente HTTP do serviço `rosto`, com
  `fretai.rosto.provedor=uniface`). O Datavalid entra depois como uma terceira implementação.
- **Cadastro**: `POST /api/motoristas/{id}/identidade` (multipart: foto da CNH + 3 quadros da selfie).
  - Aprovado (vivo e similaridade ≥ `fretai.rosto.limiar-cadastro`): guarda o **embedding da selfie**
    cifrado (AES-GCM, chave `FRETAI_ROSTO_CHAVE`) e a foto da CNH no armazenamento
    (`identidade/{motoristaId}/...`, chave nunca vinda do usuário). **A selfie não é guardada.**
  - Reprovado: vai para `EM_REVISAO`. Aí a selfie fica guardada **só até o admin decidir** e é apagada
    depois.
  - Serviço fora do ar: responde 503, não vai para a fila, e o motorista tenta mais tarde.
  - `GET /api/motoristas/{id}/identidade`: situação e motivo da recusa.
- **Exigência**: `PropostaService.enviar` e o aceite direto (`FreteService.aceitar`) recusam o motorista
  sem identidade aprovada com 422 e o código `IDENTIDADE_NECESSARIA`, no mesmo padrão do
  `CADASTRO_NECESSARIO`. Criar a conta e buscar fretes continuam livres. Quem já é motorista confere antes
  da próxima proposta.
- **Marcação no frete**: o `Frete` ganha `exigirRostoNaSaida` (boolean, começa **desmarcado**). O
  contratante escolhe ao publicar (`POST /api/fretes/empresa/{empresaId}`) ou pedir (`POST /api/fretes`)
  e pode mudar pela edição que já existe (`PUT /api/fretes/{id}`, que só vale antes de propostas). Depois
  da primeira proposta a marcação não muda mais, porque o motorista já mandou proposta sabendo dela. O
  campo vai no `FreteResponse` e aparece para o motorista na busca e no detalhe, antes de ele mandar
  proposta.
- **Saída, só nos fretes marcados**: `POST /api/fretes/{id}/conferencia-facial` (multipart: 3 quadros),
  comparada com o embedding do cadastro (`fretai.rosto.limiar-saida`, mais alto que o do cadastro, porque é
  selfie contra selfie). Grava uma `ConferenciaSaida`. Num frete marcado, `POST /api/fretes/{id}/inicio`
  só passa se houver uma conferência aprovada desse motorista nesse frete nos últimos 15 minutos. Num
  frete sem marcação, `/inicio` segue como hoje, e `/conferencia-facial` responde 422.
  - O frete não recebe imagens: ele pergunta por uma porta no `frete/domain` (ex.:
    `ConferenciaDaSaida.aprovada(freteId, motoristaId)`), implementada em `identidade/application`, no
    mesmo padrão de `DocumentosVerificados`. A dependência vai só de `identidade` para `frete`, sem ciclo
    (o `ArquiteturaTest` confere).
  - Motorista sem identidade aprovada não chega a um frete marcado, porque a exigência do cadastro barra a
    proposta e o aceite. Os fretes aceitos antes desta versão nascem desmarcados (o default da coluna é
    `FALSE`), então ninguém fica preso.
- **Falha na saída e contratante libera**: na primeira falha do frete, o contratante (empresa ou cliente)
  é avisado (`TipoNotificacao` nova, por log ou WhatsApp, fora da transação, no padrão de `AvisosDoFrete`).
  O motorista pode tentar de novo até 3 vezes em 10 minutos. `POST /api/fretes/{id}/saida/liberacao`, só
  do contratante e só depois de uma falha registrada, **inicia o transporte direto**, com o contratante
  como autor no `EventoFrete` e a observação "saída liberada pelo contratante, sem conferência facial".
  O adiantamento sai pelo mesmo `TransporteIniciado`.
  - Para comparar no pátio, o contratante de um frete aceito vê a CNH do cadastro facial pelo mesmo
    esquema dos documentos: link que expira e acesso registrado.
- **Fila do admin**: `GET /api/identidades/pendentes`, `POST /api/identidades/{id}/aprovacao` e
  `/recusa` (com motivo), espelhando a fila de documentos. Ver a CNH e a selfie usa link assinado e
  registra o acesso.
- **Perfil público**: `PerfilMotoristaResponse` ganha `rostoConferido` (e a data), por uma porta em
  `reputacao/domain`, como `DocumentosVerificados`. O frete mostra "rosto conferido na saída" na trilha.
- **LGPD**: base legal art. 11, II, "g" (prevenção à fraude na identificação). Tela de aviso clara antes
  da câmera. Seção de biometria na página de privacidade (`Legal.tsx`). Ficam guardados só o resultado,
  a nota, a data e o provedor. O embedding é apagado quando o motorista é desativado (evento
  `MotoristaDesativado` em `usuario`, que `identidade` escuta).
- **Banco**: `V19__identidade_facial.sql`, com as tabelas `verificacao_identidade` (status
  APROVADA/EM_REVISAO/RECUSADA, similaridade, confiança de vida, provedor, chave da CNH, chave da selfie
  só durante a revisão, embedding cifrado, decisão) e `conferencia_saida` (frete, motorista, aprovada,
  notas, falha técnica, quando), mais a coluna `frete.exigir_rosto_saida BOOLEAN NOT NULL DEFAULT FALSE`.

### Front
- **Perfil do motorista** (`pages/motorista/Perfil.tsx`): cartão "Conferir meu rosto", com os passos
  aviso LGPD → foto da CNH (reusa `prepararFoto` de `foto.ts`) → selfie pela câmera frontal **dentro da
  página** (`getUserMedia`, 3 quadros, sem abrir a galeria) → resultado. O erro `IDENTIDADE_NECESSARIA`
  na proposta leva a esse fluxo.
- **Publicar e pedir frete** (`empresa/PublicarFrete.tsx`, `cliente/PedirFrete.tsx`): caixa "Exigir
  conferência do rosto do motorista na saída", desmarcada, com uma linha explicando para que serve. A
  mesma caixa aparece na edição do frete da empresa, enquanto não há proposta.
- **Motorista vê antes**: o selo "Pede rosto na saída" no `CardFrete.tsx` da busca e no detalhe do frete.
- **"Carreguei, iniciar viagem"** (`FreteMotorista.tsx`): num frete marcado, abre a selfie, depois a
  conferência e depois o `/inicio`. Se falhar: "Não bateu. Tente de novo ou peça para {contratante}
  liberar a saída." Num frete sem marcação, o botão continua como hoje.
- **Contratante** (`contratante/DetalheFrete.tsx` / `PainelEntrega.tsx`): aviso "a conferência do rosto
  falhou", link para a CNH e o botão "Liberar saída", que pede para confirmar "Conferi o motorista
  pessoalmente com a CNH".
- **Admin**: página nova, irmã de `admin/DocumentosAdmin.tsx`.
- **Modo demo** (`api/demo.ts`): respostas falsas para tudo isso.

## Deixado para quem constrói (minhas escolhas, ajustáveis)
- Valores iniciais dos limiares: calibrar com a página de thresholds do uniface e com fotos reais de CNH.
  Ficam no `application.yml`.
- Número de quadros (3) e intervalo entre eles. Tentativas (3 em 10 min). Validade da conferência (15 min).
- Sem `FRETAI_ROSTO_CHAVE`: chave aleatória com aviso no log, como os outros segredos. Em produção ela é
  obrigatória, senão todo mundo refaz o cadastro facial a cada reinício.
- A marcação começa desmarcada. Os testes de integração que já chamam `/inicio` continuam valendo, porque
  usam fretes sem marcação. Os fluxos com marcação ganham testes próprios, com o verificador falso.

## Verificação
- `.\mvnw.cmd verify`: testes de domínio (máquina de exigência, limiares, liberação só depois de falha,
  só do contratante, marcação que não muda depois da primeira proposta), de service (fake reprovando e
  serviço fora do ar), de integração (cadastro facial → proposta → frete marcado → conferência → início;
  frete sem marcação → início direto; falha → aviso → liberação; desativação apaga o embedding) e o
  `ArquiteturaTest` sem ciclo.
- Serviço `rosto`: pytest com imagens de exemplo (mesma pessoa, pessoa diferente, foto de foto).
- Ponta a ponta: `docker compose up --build` com `fretai.rosto.provedor=uniface`, percorrendo o
  `requisicoes/fluxo-completo.http` com os passos novos, e o front em `npm run dev` num celular de verdade
  (câmera frontal), mais o `npm run demo`.
- README: endpoints novos, variáveis (`FRETAI_ROSTO_*`), o serviço no compose e as pendências (licença
  do EdgeFace, modelo de WhatsApp para a saída sem conferência).

# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Principal: o caminhoneiro autônomo ("João", 47 anos, carreteiro).** Usa só o celular, muitas vezes na cabine, no sol, com uma mão e sinal ruim na estrada. Lê pouco e rápido. Em 2 segundos quer saber de onde, para onde, quanto, se o pagamento é garantido e se a empresa é séria. Já levou calote e desconfia de valor alto demais. Pensa em R$/km e em "volto vazio?". Fala carreta, truck, bitrem, sider, baú, eixo, frete de retorno, adiantamento, saldo, canhoto, RNTRC.
- **Principal: a empresa com carga ("Carla", analista de logística de uma indústria de cerâmica).** Usa o computador, com várias abas abertas e vários fretes por semana. Publica, compara propostas, confere o motorista (nota, documentos, caminhão) e acompanha a entrega. Precisa provar internamente que pagou certo, por isso valoriza a trilha de auditoria e o canhoto com foto e GPS. A empresa pode ser embarcador (dono da carga) ou agenciador (intermediário), e o agenciador aparece marcado no frete.
- **Secundário: o cliente pessoa física** que contrata uma mudança ou um frete avulso. É o fluxo original e continua funcionando ao lado do marketplace, mas o foco do produto é o B2B.
- **Operação: o administrador do Fretaí** verifica documentos, decide contestações de entrega e mantém a tabela do piso ANTT. Trabalha no computador, em telas densas.
- **Recebedor da carga (sem conta):** recebe por WhatsApp um código de 8 letras e precisa de uma única tela pública, simples, para contestar a entrega.

## Product Purpose

O Fretaí acaba com o calote no frete. É um marketplace que liga empresas que têm carga a caminhoneiros autônomos e garante o pagamento antes de a carga sair. O sucesso é o motorista nunca ficar sem o saldo, e a empresa conseguir provar quem dirigiu, o que chegou e quanto pagou.

## Positioning

O dinheiro existe antes de a carga sair. No aceite, a empresa paga por Pix e o valor fica retido no provedor de pagamento (PSP). O adiantamento sai quando a carga sai, e o saldo sai quando o canhoto digital (foto, assinatura do recebedor, GPS a até 500 m do destino) é aceito e o prazo de contestação fecha. O Fretaí nunca guarda dinheiro: só orquestra o PSP.

O concorrente principal é a Fretebras, uma vitrine de cargas sem garantia de pagamento.

## Operating Context

- **Ciclo do frete:** publicado → proposta enviada → aceito (Pix gerado) → em trânsito (adiantamento liberado) → entregue (canhoto) → pago (saldo liberado depois da janela de contestação). Dá para cancelar até a saída.
- **Propostas** vão nos dois sentidos, e o preço é negociável entre as partes.
- **Preço:** o piso mínimo da ANTT (Lei 13.703/2018) aparece em todo frete. A API avisa quando a oferta está abaixo dele, e quando está muito acima da média de rotas parecidas (o golpe do "fretão").
- **Identidade:** no cadastro, uma selfie com prova de vida é comparada com a foto da CNH, e um administrador confere se a CNH é a da conta. O motorista não negocia sem passar. Quando o contratante pede, a selfie se repete na saída.
- **Documentos (CNH, CRLV)** ficam no sistema. A empresa só os vê depois de aceitar aquele motorista, por link que expira, e cada acesso fica registrado.
- **Reputação** dos dois lados depois da entrega. Para a empresa, entra o percentual de saldos pagos em dia.
- **Avisos** saem por WhatsApp. O e-mail da conta serve para recuperar a senha.
- **Entrega do app:** PWA. O motorista instala no celular (tema escuro por padrão) e a empresa usa no computador (tema claro por padrão).

## Capabilities and Constraints

- **Estágio:** pré-lançamento, sem usuários reais. A integração com o PSP Asaas ainda não rodou nem no sandbox. O piso ANTT usa a Tabela A da Portaria SUROC nº 22/2026.
- **Mercado:** Brasil inteiro, qualquer rota rodoviária, desde o lançamento.
- **Papéis:** CLIENTE (pessoa física), EMPRESA (representante da empresa), MOTORISTA, ADMIN.
- **A interface usa só campos que existem na API.** Se uma tela precisar de algo que a API não tem, marcar como "precisa de API" em vez de inventar.
- **Não há chat no app.** Depois de fechar, cada lado tem um link de WhatsApp para o outro.
- **Modo demo** (`npm run demo`): dados de exemplo em memória, sob uma faixa visível de "Modo demonstração".

## Brand Commitments

- **Nome:** Fretaí.
- **Logo:** o símbolo carreta-pista do dono do produto, sem nome escrito, em `frontend/src/components/Marca.tsx` e `frontend/design/marca/`. O nome ao lado é texto provisório.
- **Voz:** português do Brasil, direto e respeitoso, sem jargão financeiro. Fala como o caminhoneiro fala. Toda frase passa pelo teste "o João entende em 2 segundos?". É "Pagamento garantido", não "escrow ativo". É "O dinheiro já está guardado. Pode carregar.", não "Status: RETIDO".
- **Promessa:** "aqui o dinheiro é sério". A confiança de um banco digital, na linguagem de quem vive na estrada.
- **Paleta aprovada:** o dono do produto aprovou as paletas clara e escura de `frontend/src/styles/tokens.css` em 2026-11-07. Trocar uma cor pede nova aprovação.

## Evidence on Hand

- Backend e front funcionando no fluxo inteiro. O passo a passo está em `requisicoes/fluxo-completo.http`.
- Dados de demonstração em `frontend/src/api/demo.ts`. São só exemplo e precisam vir marcados como tal onde aparecerem.
- Briefing de design em `docs/briefing-design-figma.md`. Registro das decisões do front em `frontend/anti-slop-brief.md`. Canvas de design em `frontend/design/canvas/`.
- **Não existem e não podem ser inventados:** números de uso ou tração, clientes, depoimentos, imprensa, logos de parceiros, valores reais da ANTT e qualquer afirmação de pagamento em produção.

## Product Principles

1. **Dinheiro é sagrado.** Todo valor tem contexto (piso, média, que parte do pagamento é), e "garantido" só aparece quando o dinheiro está mesmo retido ou liberado.
2. **O motorista decide em 2 segundos.** Primeiro vêm origem, destino, valor, garantia e a seriedade da empresa. Nenhuma tela pede para fazer conta: R$/km, adiantamento em reais e margem já vêm prontos.
3. **Provar o que aconteceu.** Histórico, canhoto com foto e GPS e registro de quem abriu cada documento. A empresa tem de conseguir mostrar o que fez.
4. **Confiança dos dois lados.** A empresa é verificada para o motorista (histórico de pagamento) e o motorista para a empresa (rosto, documentos).
5. **Estado vazio e de erro diz o próximo passo.**

## Accessibility & Inclusion

- **Contexto do motorista:** uma mão, sol direto, talvez luva, sinal fraco. Isso pede alvo de toque de 48 px, alto contraste e a ação principal no alcance do polegar.
- **Contraste:** os pares de texto e fundo são calculados pela fórmula WCAG 2.x, como registrado em `tokens.css`.
- **Movimento reduzido:** com o movimento reduzido ligado no sistema, tudo aparece no estado final.
- **Leitura:** português curto e simples, para baixa escolaridade e leitura rápida.

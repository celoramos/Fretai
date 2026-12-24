---
name: Fretaí
description: Frete com o pagamento garantido antes de a carga sair.
colors:
  papel-de-canhoto: "#FAFAF8"
  superficie: "#FFFFFF"
  tinta-de-boleia: "#1C1F24"
  tinta-secundaria: "#5B6270"
  linha-divisoria: "#E6E4DF"
  borda-de-campo: "#8A8F98"
  faixa-amarela: "#FFC629"
  asfalto: "#2A2F38"
  verde-garantido: "#007A51"
  laranja-de-alerta: "#C2410C"
  vermelho-de-perigo: "#C92A2A"
  azul-de-placa: "#1F5FAD"
  noite-fundo: "#14171C"
  noite-superficie: "#1E222A"
  noite-linha: "#2A2F3A"
  noite-tinta: "#F2F0EA"
  noite-tinta-secundaria: "#A3A9B5"
  noite-asfalto: "#0A0C0F"
  noite-acostamento: "#4A5160"
  noite-verde-garantido: "#2FBF84"
  noite-laranja-de-alerta: "#FB8C4B"
  noite-vermelho-de-perigo: "#FF6B6B"
  noite-azul-de-placa: "#6EA8F0"
typography:
  display:
    fontFamily: "Barlow Semi Condensed, Barlow, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: "Barlow Semi Condensed, Barlow, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.1
  title:
    fontFamily: "Barlow Semi Condensed, Barlow, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.1
  title-small:
    fontFamily: "Barlow Semi Condensed, Barlow, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.1
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.45
  caption:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.45
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
rounded:
  sinalizacao: "4px"
  controle: "12px"
  cartao: "16px"
  pilula: "999px"
spacing:
  esp-1: "4px"
  esp-2: "8px"
  esp-3: "12px"
  esp-4: "16px"
  esp-6: "24px"
  esp-8: "32px"
  esp-12: "48px"
components:
  button-primary:
    backgroundColor: "{colors.tinta-de-boleia}"
    textColor: "{colors.papel-de-canhoto}"
    rounded: "{rounded.pilula}"
    padding: "0 16px"
    height: "48px"
  button-primary-active:
    backgroundColor: "{colors.tinta-secundaria}"
    textColor: "{colors.papel-de-canhoto}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.tinta-de-boleia}"
    rounded: "{rounded.pilula}"
    padding: "0 16px"
    height: "48px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.tinta-de-boleia}"
    rounded: "{rounded.pilula}"
    height: "48px"
  button-danger:
    backgroundColor: "{colors.vermelho-de-perigo}"
    textColor: "{colors.superficie}"
    rounded: "{rounded.pilula}"
    height: "48px"
  input:
    backgroundColor: "{colors.superficie}"
    textColor: "{colors.tinta-de-boleia}"
    rounded: "{rounded.controle}"
    padding: "0 12px"
    height: "48px"
  card:
    backgroundColor: "{colors.superficie}"
    rounded: "{rounded.cartao}"
    padding: "16px"
  filter-chip:
    backgroundColor: "transparent"
    textColor: "{colors.tinta-secundaria}"
    rounded: "{rounded.pilula}"
    padding: "0 12px"
    height: "48px"
  filter-chip-selected:
    backgroundColor: "{colors.tinta-de-boleia}"
    textColor: "{colors.papel-de-canhoto}"
  km-marker:
    backgroundColor: "{colors.asfalto}"
    textColor: "{colors.faixa-amarela}"
    typography: "{typography.caption}"
    rounded: "{rounded.sinalizacao}"
    padding: "0 8px"
---

# Design System: Fretaí

## Overview

**Creative North Star: "Rodovia + cofre"**

A interface empresta a linguagem da sinalização rodoviária brasileira (asfalto, faixa tracejada, marco de quilômetro, placa) e a junta com a solidez de um app de banco quando o assunto é dinheiro. A estrada é a assinatura: no detalhe de cada frete ela mostra a rota, o caminhão que leva a carga e onde está o dinheiro. Nas listas ela encolhe para uma faixa de asfalto com tracejado amarelo e o km no meio. O cofre é a regra: o verde só aparece quando há dinheiro guardado ou liberado, e por isso vira um sinal em que se confia.

Fora dessas duas assinaturas, o sistema é sóbrio. Tinta sobre fundo, conteúdo em cartões arredondados, ações em pílula, uma cor de estado por vez e sempre no texto, nunca como fundo tingido. A temperatura é minimalista por decisão do dono do produto. A referência de forma (cartão e pílula) vem dos apps de entrega e corrida, para o motorista reconhecer o gesto. A cara vem da estrada.

A densidade muda com quem usa. O motorista fica no celular, em tema escuro por padrão, com uma coluna, pouca coisa por tela e alvos de 48 px. A empresa fica no computador, em tema claro por padrão, com tabela, comparador lado a lado e alvos de no mínimo 40 px. Os dois temas foram aprovados pelo dono do produto em 2026-11-07, e trocar uma cor pede nova aprovação.

**Key Characteristics:**
- Amarelo só na rota (tracejado e km) e no foco do tema escuro.
- Verde só para dinheiro garantido ou liberado.
- Estado é cor de texto mais palavra, nunca fundo tingido.
- Barlow em tudo. Semi Condensed em peso 700 para título, cidade e valor, como as placas.
- Cartão com raio de 16 e pílula; canto de 4 só no que imita sinalização.
- Todo contraste calculado pela fórmula WCAG 2.x e anotado em `frontend/src/styles/tokens.css`.

## Colors

A paleta é neutra e quente, com uma única cor de assinatura (a faixa amarela) presa à estrada e quatro cores de estado que só aparecem como texto.

### Primary
- **Tinta de Boleia** (#1C1F24; no escuro, #F2F0EA): cor da ação principal (pílula cheia) e do texto. Inverte com o tema sem regra extra, porque tinta e fundo trocam de lugar.
- **Faixa Amarela** (#FFC629): o tracejado da pista e o número do km. No escuro, também o anel de foco. Sobre o papel claro o amarelo sozinho dá contraste de 1,43, por isso ele sempre vai pintado sobre asfalto (8,55 no claro, 12,46 no escuro).
- **Asfalto** (#2A2F38; no escuro, #0A0C0F, com o acostamento #4A5160 marcando a borda): a pista da linha de rota e o fundo do marco de km. No claro, também é o corpo da carreta do logo.

### Secondary
- **Verde Garantido** (#007A51; no escuro, #2FBF84): exclusivo do dinheiro guardado ou liberado, como o selo "Pagamento garantido", a situação das parcelas embaixo da estrada e o valor recebido.
- **Laranja de Alerta** (#C2410C; no escuro, #FB8C4B): oferta abaixo do piso ANTT, "fretão", saldo bloqueado por contestação, Pix pendente.
- **Vermelho de Perigo** (#C92A2A; no escuro, #FF6B6B): erro de campo e ação sem volta (cancelar, recusar).
- **Azul de Placa** (#1F5FAD; no escuro, #6EA8F0): link e informação, como a placa azul de serviço da rodovia. No claro, também o anel de foco.

### Neutral
- **Papel de Canhoto** (#FAFAF8; no escuro, #14171C): fundo da página. Quase neutro, porque o creme de antes lia como papel velho.
- **Superfície** (#FFFFFF; no escuro, #1E222A): cartão, campo e folha de negociação.
- **Tinta Secundária** (#5B6270; no escuro, #A3A9B5): rótulos, legendas, a unidade "R$" e o estado neutro.
- **Linha Divisória** (#E6E4DF; no escuro, #2A2F3A): só divisória decorativa e hover de controle discreto.
- **Borda de Campo** (#8A8F98; no escuro, #6B7280): contorno de campo e de botão secundário (3,25 sobre a superfície).
- **Branco de QR** (#FFFFFF em qualquer tema): fundo do QR do Pix e da assinatura do canhoto, porque leitor de câmera e impressão pedem branco.

### Named Rules
**The Faixa Rule.** O amarelo aparece em três lugares e mais nenhum: o tracejado da pista, o número do km e o foco no tema escuro. Ação principal, destaque e ícone nunca usam amarelo.

**The Cofre Rule.** Verde significa dinheiro guardado ou liberado. Sobra da calculadora, sucesso de formulário e "tudo certo" não usam verde: ficam na tinta.

**The Texto-Não-Fundo Rule.** Estado é a cor do texto mais uma palavra ("Garantido", "Abaixo do piso"). Nenhum estado ganha fundo tingido, faixa ou etiqueta colorida.

## Typography

**Display Font:** Barlow Semi Condensed (com Barlow e system-ui)
**Body Font:** Barlow (com system-ui)
**Label/Mono Font:** JetBrains Mono (com ui-monospace)

**Character:** Barlow é a família das placas de rodovia. A versão Semi Condensed em 700 dá a título, cidade e valor a firmeza de uma placa, e a Barlow regular mantém o corpo legível no sol. A mono fica para o que é código de máquina: placa do veículo, CEP e copia-e-cola do Pix.

### Hierarchy
- **Display** (700, 2.5rem → 3.5rem a partir de 1024 px, 1.1): título da página pública e o número principal de uma tela.
- **Headline** (700, 1.75rem → 2.25rem, 1.1): H1 de tela e valor grande (`valor--grande`).
- **Title** (700, 1.375rem → 1.75rem, 1.1): H2 de seção.
- **Title small** (700, 1.125rem → 1.375rem, 1.1): H3, cidade da rota no cartão e número de campo de valor. No celular, também a cidade e o valor da estrada, que sobem para Headline a partir de 900 px.
- **Body** (400, 1rem, 1.45): todo texto corrido.
- **Label** (500, 0.875rem): rótulo de campo, detalhe, chip de piso, selo.
- **Caption** (400, 0.75rem): nota de apoio e km em miniatura. No app do motorista sobe para 0.875rem.

### Named Rules
**The Placa Rule.** Cidade, valor e título usam Barlow Semi Condensed em 700. Valor em dinheiro usa sempre `tabular-nums`, e o "R$" fica em 55% do tamanho do número, na tinta secundária, para ler como unidade.

**The Sol Rule.** No app do motorista nada fica abaixo de 14 px, nem o "R$" ao lado do número, e todo toque tem pelo menos 48 px. Telefone e linha de lista são botão ou linha inteira, nunca um link no meio do texto.

**The Centavo Rule.** Extrato e pagamentos mostram centavos, porque a soma tem de bater com as linhas. No resto do app os centavos aparecem só quando existem: R$ 2.250, mas R$ 2.553,75. Arredondar o total faria o botão prometer um valor e o frete fechar por outro. Só estimativa ("Sobra ≈") arredonda.

## Layout

Mobile primeiro, numa grade de 4 px que usa só os degraus 4, 8, 12, 16, 24, 32 e 48. O conteúdo tem no máximo 1120 px. A coluna do celular tem 560 px. Formulário de entrada, 380 px. Coluna de proposta no comparador, 280 px. Pagamento, 720 px.

A primeira quebra é em 900 px, que passa a duas colunas e aumenta o padding do cartão de 16 para 24. A segunda é em 1024 px, que sobe a escala de tipo para o desktop. Media query não lê `var()`, então mudar a largura no token exige mudar a query.

- **Motorista:** uma coluna, pouca coisa por tela, barra de baixo com quatro destinos (Fretes, Meus fretes, Calculadora, Perfil), ícone sobre rótulo e ação principal no alcance do polegar.
- **Empresa e administrador:** navegação no topo (três seções) para a tabela de fretes usar a largura inteira, e comparador de propostas lado a lado.
- **Cliente pessoa física:** uma coluna de cartões, um por frete, com o próximo passo escrito no fim de cada um. A barra de cima não tem navegação.
- Campos curtos medem o que cabe neles, em `ch`: CEP 14ch, valor 16ch.

## Elevation & Depth

Híbrido por tema. No claro, o cartão sai do fundo com uma sombra curta e outra longa, da cor da tinta, sem borda. No escuro sombra não aparece: o cartão se separa pela superfície mais clara e por um contorno de 1 px na cor da linha. Fora o cartão, tudo é plano. Pergunta em dialog escurece a página com um véu (tinta a 45% no claro, preto a 60% no escuro), e a página continua reconhecível atrás.

### Shadow Vocabulary
- **Cartão claro** (`box-shadow: 0 1px 2px rgb(28 31 36 / 0.06), 0 8px 24px rgb(28 31 36 / 0.08)`): todo cartão no tema claro.
- **Cartão escuro** (`box-shadow: 0 0 0 1px #2A2F3A`): todo cartão no tema escuro.

### Named Rules
**The One-Card Rule.** Só o cartão tem elevação. Botão, campo, chip e menu não ganham sombra. O hover do botão primário é um anel interno de 1 px na cor do fundo, não sombra.

## Shapes

Três famílias de canto, cada uma com motivo:
- **Sinalização** (4 px): o que imita placa ou pista, como a faixa de rota, o marco de km, a placa do veículo e o código Pix. Placa de rodovia tem canto quase vivo.
- **Controle** (12 px): campo de texto e select, a 3/4 do cartão, para o campo dentro do cartão ler como da mesma família.
- **Cartão e pílula** (16 px e 999 px): cartão, e todo botão, filtro e seletor.

A moldura da selfie é uma elipse do tamanho da caixa: é geometria, não canto. Linhas finas de 1 px separam seções. O anel de foco tem 3 px, recuado 2 px.

## Components

Firmes e ao alcance do polegar: pílula de 48 px em tinta cheia, cartão com sombra curta no claro e contorno no escuro. Nada brilha, e tudo se acha com uma mão.

### Buttons
- **Shape:** pílula (999 px), altura mínima de 48 px no motorista e no cliente, 40 px na empresa. Peso 600.
- **Primary:** tinta cheia com texto na cor do fundo. Hover ganha um anel interno de 1 px na cor do fundo. Pressionado cai para a tinta secundária.
- **Secondary:** transparente, contorno na borda de campo. Hover escurece o contorno para a tinta. Pressionado ganha o fundo da linha.
- **Ghost:** transparente, sem contorno. Hover e pressionado ganham o fundo da linha.
- **Danger:** vermelho cheio. Pressionado inverte para contorno vermelho. Só em ação sem volta, sempre com confirmação, e o rótulo diz o que move ("Liberar o saldo", "Cancelar o frete").
- **Disabled:** opacidade de 0,55 e cursor de bloqueado.

### Chips
- **Filtro:** pílula de 48 px com contorno na cor da linha e texto na tinta secundária. Hover leva o contorno à borda de campo e o texto à tinta. Selecionado fica em tinta cheia, com um indicador que desliza até a nova escolha (Motion). A contagem vem em `tabular-nums`.
- **Chip de piso ANTT:** texto sem caixa, rótulo na tinta secundária e valor na tinta em 600. Abaixo do piso, tudo vai para o laranja de alerta. Os valores de exemplo trazem a legenda "exemplo".
- **Selo "Pagamento garantido":** ícone e texto em verde garantido, label em 600, sem fundo.

### Cards / Containers
- **Corner Style:** 16 px.
- **Background:** superfície.
- **Shadow Strategy:** sombra de cartão no claro, contorno no escuro (ver Elevation & Depth).
- **Border:** nenhuma no claro.
- **Internal Padding:** 16 px no celular, 24 px a partir de 900 px. A lista de cartões tem espaço de 12 px entre eles.

### Inputs / Fields
- **Style:** contorno de 1 px na borda de campo, raio de 12 px, fundo de superfície, altura mínima de 48 px e padding lateral de 12 px. O rótulo fica acima, em label 500 na tinta secundária. Nas telas de motorista, cliente, entrar e cadastro, o rótulo fica na tinta em 600.
- **Hover:** o contorno vai para a tinta.
- **Focus:** anel de 3 px recuado 2 px, em azul de placa no claro e faixa amarela no escuro.
- **Error:** contorno de 2 px em vermelho de perigo e mensagem embaixo em label vermelho.
- **Números:** campo de valor em Barlow Semi Condensed 700, title small, `tabular-nums`. O placeholder volta para o corpo regular, para não parecer valor digitado.

### Navigation
- **Motorista:** barra de baixo com quatro destinos, ícone sobre rótulo, como nos apps de entrega.
- **Empresa e admin:** navegação no topo com três seções.
- **Abas:** texto na tinta secundária sobre uma linha de baixo. A aba ativa vai para a tinta.
- **Segmentado:** o indicador da escolha desliza (Motion) e o texto da opção ativa inverte para a cor do fundo.

### A estrada (signature)
A assinatura do sistema (`components/Estrada.tsx`). Aparece no detalhe do frete dos três papéis e nos exemplos da página inicial, uma por tela. De cima para baixo:
- **As cidades,** uma em cada ponta, em Barlow Semi Condensed 700, com a UF ao lado na tinta secundária. No frete de pessoa física o nome grande é o bairro e a cidade fica ao lado. O km vai no meio. Embaixo de cada nome, o combinado (dia da coleta, prazo) vira o acontecido (hora da saída, hora da chegada).
- **A cena:** a doca (empresa) ou a casa (pessoa física) nas duas pontas, e o veículo que leva a carga. Ele tem três lugares: coleta, estrada e entrega. A API não informa a posição, então a tela não finge rastrear.
- **O asfalto,** com a faixa acesa no trecho andado e apagada (opacidade de 0,32) no que falta, e o dinheiro: "Na saída" e "Na entrega", cada um com o valor, um ícone e uma frase que diz onde ele está. As partes sempre somam o total do frete.

A cena fala antes do texto. Sem o Pix, o caminhão fica fora do quadro. Com o Pix guardado, está na doca com a lona aberta e a carga entrando. Na estrada, lona fechada. Entregue, aberta e vazia.

O asfalto é escuro nos dois temas, então o texto sobre ele usa sempre as cores do tema escuro (`--asfalto-*`), com contraste de no mínimo 5,70.

Animação: quando a etapa muda, o caminhão anda até o lugar novo em 600 ms, as rodas giram e a faixa acende junto. Uma vez, e só quando muda.

### Ícones
Um conjunto só, em `src/icones`: Tabler (MIT), numa caixa de 24, traço de 1,6 px que não muda com o tamanho e a cor do texto em volta. Vêm sempre com rótulo ou `aria-label`. Ícone novo entra em `tracos.ts`; tela nenhuma desenha `<svg>` solto. A marca, o G do Google, a frota e a estrada são desenho, não ícone.

### A frota
Doze veículos (de utilitário a rodotrem) e nove carrocerias, em perfil técnico (`src/frota`): medidas em decímetros, na mesma escala entre si, eixos e proporção do veículo real, frente para a direita. É dado puro, com teste para cada combinação. As cores são da paleta (`--frota-*`) e mudam com o tema. O desenho nunca é a única fonte: o nome do veículo está sempre escrito.
- **Miniatura:** nas listas, some o detalhe fino e o contorno engrossa.
- **Carga, lugar e guia de foto** seguem o mesmo traço. O guia de foto tem visor escuro nos dois temas, como a câmera que abre em seguida.
- **Tela vazia:** um pedaço da mesma estrada mostra o que falta. Só nas telas principais; fila vazia do administrador é boa notícia e fica sem desenho.

### Linha de rota
A estrada em uma linha, para listas e resumos. Origem e destino nas pontas e, no meio, a pista de asfalto (raio de 4) com tracejado amarelo de 3 px (traço e vão de 14 px) e o marco de km centralizado, em asfalto com número amarelo. A pista nunca fica menor que duas vezes 48 px. Variantes:
- **Empilhada:** os dois nomes numa linha e a pista inteira embaixo, para cartões estreitos.
- **Km em miniatura:** só o marco, nas listas onde a linha inteira não cabe.

Animação: a pista abre da origem ao destino em 600 ms e o km aparece no meio do caminho, uma vez só.

### O frete na lista do motorista
Uma linha por frete, sem cartão, separada por fio (`components/CardFrete.tsx`, `.frete-l`). A ordem de leitura é a da decisão: valor e R$ por km na primeira linha, a rota, o veículo sobre um trecho de estrada, e embaixo o dia, a carga e quem contrata. O trecho de estrada tem o comprimento da viagem em relação à mais longa da lista, com a distância escrita ao lado. Em 390 px cabem quatro fretes inteiros na primeira tela.
- **Alerta** (abaixo do piso, valor suspeito) é uma linha de texto laranja no fim.
- **Frete que o motorista não leva** vai para o fim da lista, apagado, com o motivo legível.

### Uma ação por vez
No frete do motorista, o painel preso embaixo (`.frete-m__acoes`; ao lado, no computador) tem um botão, o próximo passo, e uma linha de ajuda. Passa de 130 px de altura só se houver erro longo. A regra de qual é o passo fica em `src/passo.ts`, com teste.
- **O que está acontecendo** é dito no corpo, logo abaixo da estrada: uma frase em title small, os detalhes dela e as linhas de lugar e de contato, cada uma com o seu botão ("Mapa", "Conversar").
- **Duas saídas de mesmo peso** ("Aceitar" e "Propor outro") dividem a linha do botão. Uma saída que desfaz ("Desistir do frete") fica no fim da página, longe do polegar.
- **O passo nunca prende.** Se o GPS falha, o botão vira "Tentar de novo" com "Seguir sem marcar" ao lado.
- **Formulário abre numa folha,** e o painel continua com um botão.
- **Escolha de número com poucos valores comuns** (o adiantamento) é uma fila de pílulas, não controle deslizante: no caminhão, o polegar não acerta 40%.
- **Foto de documento** mostra o guia antes da câmera, com uma frase sobre o erro mais comum.

### As propostas, linha por linha
No computador, uma tabela com um assunto por linha e um motorista por coluna (`.comparador`), para o olho comparar na horizontal. No celular, uma proposta embaixo da outra, com o nome e o valor em cima. A ordem fica em `src/propostas.ts`, com teste: primeiro quem pode fechar, do menor valor para o maior.
- **O botão de aceitar só existe onde dá para fechar.** Nas outras colunas, no lugar dele, o que falta e quem resolve.
- **O valor vem com a diferença** para o que a empresa ofereceu ("R$ 250 a menos").
- **Os caminhões ficam na mesma escala entre si:** o maior enche a coluna.
- **"Menor valor" e "Melhor nota"** só aparecem com duas propostas que podem fechar, e sem empate.
- Documento conferido é texto comum; só o que falta ganha a cor de alerta.

### A lista ao lado do detalhe
A partir de 1200px, o frete da empresa abre com os outros fretes à esquerda (`.ao-lado`), para trocar de um a outro sem voltar. Abaixo disso fica só o detalhe, e a lista nem é buscada.
- **Mesmos grupos dos filtros** da tela Fretes (`src/fretesDaEmpresa.ts`, com teste), um embaixo do outro, com a contagem.
- **O que espera a empresa vem escrito como ação** ("Responder propostas", "Pagar o Pix") e o link já abre a aba que resolve. O resto mostra o estado.
- **Trocar de frete não recarrega a lista** nem perde a rolagem dela. Aceitar, recusar ou cancelar atualiza.
- O frete aberto tem o fundo da linha, sem barra colorida do lado.

### O resumo de quem publica
Ao lado do formulário de publicar e editar (`.publicar__resumo`), o frete se forma na mesma estrada em que vai aparecer depois: cidades, distância, o caminhão e, no asfalto, o piso da ANTT perto do valor da empresa. A partir de 1024px ele fica à vista enquanto o formulário rola, com o botão de publicar junto; no celular vem logo antes do botão.
- **A conta é da API** (`GET /api/fretes/empresa/{id}/previa`), a mesma do frete publicado. A tela pergunta meio segundo depois da última mudança e guarda a rota quando só muda a carga ou o caminhão.
- **O caminhão desenhado é o da conta:** o de menos eixos entre os marcados. Sem nenhum marcado, a pista fica sem caminhão.
- **Abaixo do piso é laranja de alerta e frase inteira** ("R$ 120 abaixo do piso. A lei não permite contratar por menos."). Com a tabela de exemplo, só a diferença. Em feriado, avisa que falta somar o adicional, sem alerta.
- **O resumo nunca trava o botão.** CEP errado, mapa sem resposta ou conta que falhou viram uma frase no asfalto; quem recusa é a API.

## Do's and Don'ts

### Do:
- **Do** passar toda cor, tamanho, raio e duração por `var(--...)` de `tokens.css`. Nenhuma regra digita valor.
- **Do** calcular e anotar o contraste de todo par novo de texto e fundo, nos dois temas.
- **Do** usar o tema escuro como padrão do motorista e o claro como padrão da empresa.
- **Do** dar contexto a todo valor em dinheiro (piso, média, parte de quê) e mostrar "R$" a 55% do número, na tinta secundária.
- **Do** manter o movimento só onde ele conta algo: o caminhão andando quando o frete muda de etapa, a pista abrindo, o indicador deslizando, a lista chegando em cascata. Com movimento reduzido no sistema, tudo aparece pronto.
- **Do** escrever em estado vazio e de erro o próximo passo.

### Don't:
- **Don't** usar o amarelo da faixa fora da pista, do km e do foco no escuro, inclusive na ação principal.
- **Don't** usar verde para nada que não seja dinheiro garantido ou liberado.
- **Don't** pintar fundo de estado (etiqueta, faixa ou aviso colorido). Estado é a cor do texto.
- **Don't** desenhar a placa Mercosul, os marcos em asfalto como moldura ou os avisos com fundo colorido da rota "Placa", que o dono do produto descartou por ser carregada.
- **Don't** usar gradiente roxo ou azul, ilustração 3D de bonequinho, caminhão de desenho animado (com rosto, fumaça, contorno grosso ou proporção de brinquedo) ou glassmorphism. O caminhão do Fretaí é o perfil técnico da frota (ver A frota).
- **Don't** pôr números de tração, depoimentos ou logos de cliente: nenhum existe.
- **Don't** animar em loop nem fazer número "contar".

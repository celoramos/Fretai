# Avisos por WhatsApp

É opcional: sem ele o Fretaí funciona igual, e os avisos ficam só no log. Para ligar:

1. No [WhatsApp Manager](https://business.facebook.com/wa/manage/), com o número da empresa verificado, crie os modelos abaixo: categoria **Utilidade**, idioma **Português (BR)**, só o corpo. O nome tem de ser igual, e a Meta pede um exemplo para cada variável.
2. Espere a aprovação de cada um, que leva até 24 horas.
3. No `.env`, preencha `WHATSAPP_TOKEN` (de um usuário do sistema: o do painel de testes vence em horas), `WHATSAPP_PHONE_NUMBER_ID` e `FRETAI_SUPORTE_TELEFONE`, e troque `WHATSAPP_HABILITADO` para `true`.
4. Rode `docker compose up -d --wait`.

Modelo que a Meta não aprovou não sai, e o log da API diz qual. O texto pode mudar, mas as variáveis têm de ficar nesta ordem: é a ordem em que a API manda os valores.

## Para o motorista

### fretai_frete_perto

```text
Frete novo perto de você: {{1}}, por {{2}}. Veja os detalhes no app do Fretaí.
```

Exemplos: Salvador/BA → Feira de Santana/BA | R$ 1.250,00

### fretai_proposta_recusada

```text
Sua proposta para o frete {{1}}, de {{2}}, foi recusada. Se o frete ainda estiver aberto, você pode mandar outra no app do Fretaí.
```

Exemplos: Salvador/BA → Feira de Santana/BA | R$ 1.250,00

### fretai_aceite

```text
Frete fechado: {{1}}, por {{2}}. Acompanhe pelo app do Fretaí.
```

Exemplos: Salvador/BA → Feira de Santana/BA | R$ 1.250,00

### fretai_retorno

```text
Tem frete de volta para você: {{1}} saindo perto de {{2}}. Veja no app do Fretaí.
```

Exemplos: 3 | Feira de Santana

### fretai_frete_cancelado

Vai também para quem contratou, quando é o suporte que cancela.

```text
O frete {{1}} foi cancelado. Veja os detalhes no app do Fretaí.
```

Exemplos: Salvador/BA → Feira de Santana/BA

### fretai_pagamento_retido

```text
Pagamento de {{1}} garantido para o frete {{2}}. Pode carregar.
```

Exemplos: R$ 1.250,00 | Salvador/BA → Feira de Santana/BA

### fretai_saldo_liberado

```text
Saldo de {{1}} do frete {{2}} liberado na sua chave Pix.
```

Exemplos: R$ 625,00 | Salvador/BA → Feira de Santana/BA

### fretai_estadia_paga

```text
A estadia de {{1}} do frete {{2}} foi enviada para a sua chave Pix.
```

Exemplos: R$ 180,00 | Salvador/BA → Feira de Santana/BA

### fretai_pix_nao_chegou

```text
O Pix de {{1}} do frete {{2}} não chegou até você. Confira a sua chave Pix no Perfil do app do Fretaí; o suporte reenvia.
```

Exemplos: R$ 625,00 | Salvador/BA → Feira de Santana/BA

### fretai_chave_pix_trocada

```text
Seus fretes no Fretaí passaram a cair em uma chave Pix nova. Se não foi você, troque a senha agora e fale com o suporte.
```

### fretai_entrega_contestada

```text
A entrega do frete {{1}} foi contestada. O saldo fica guardado até o suporte decidir.
```

Exemplos: Salvador/BA → Feira de Santana/BA

### fretai_rosto_conferido

```text
Seu rosto e sua CNH foram conferidos. Você já pode mandar proposta e fechar frete no Fretaí.
```

### fretai_rosto_recusado

```text
Seu cadastro facial foi recusado. Motivo: "{{1}}". Faça de novo no Perfil, dentro do app do Fretaí.
```

Exemplos: A foto da CNH está borrada.

### fretai_documento_recusado

```text
Seu documento ({{1}}) foi recusado. Motivo: "{{2}}". Troque o arquivo no Perfil, dentro do app do Fretaí.
```

Exemplos: CRLV | O documento está vencido.

### fretai_documento_vencendo

```text
Seu documento ({{1}}) vence em {{2}}. Atualize no Perfil, dentro do app do Fretaí: com ele vencido, você não consegue fechar frete.
```

Exemplos: CNH | 15/03/2027

## Para quem contrata

### fretai_proposta

Vai também para o motorista, quando a proposta é de quem contrata.

```text
Proposta de {{1}} para o frete {{2}}, no valor de {{3}}. Responda no app do Fretaí.
```

Exemplos: Carlos Lima | Salvador/BA → Feira de Santana/BA | R$ 1.250,00

### fretai_motorista_aceitou

```text
Seu frete foi aceito por {{1}}. A viagem é {{2}}, por {{3}}. Pague o Pix no app do Fretaí para garantir.
```

Exemplos: Carlos Lima | Salvador/BA → Feira de Santana/BA | R$ 1.250,00

### fretai_motorista_desistiu

```text
Seu frete ficou sem motorista: {{1}} desistiu de {{2}}. Veja o motivo no app do Fretaí.
```

Exemplos: Carlos Lima | Salvador/BA → Feira de Santana/BA

### fretai_saida_nao_conferida

```text
A conferência do rosto de {{1}} na saída de {{2}} não bateu. Confira a CNH no app do Fretaí e libere a saída se for a mesma pessoa.
```

Exemplos: Carlos Lima | Salvador/BA → Feira de Santana/BA

### fretai_estadia_a_pagar

```text
O caminhão do frete {{1}} ficou parado além do tempo livre. A estadia deu {{2}}: pague por Pix no Fretaí, e o valor inteiro vai para o motorista.
```

Exemplos: Salvador/BA → Feira de Santana/BA | R$ 180,00

### fretai_contestacao_decidida

Vai também para o motorista.

```text
A contestação do frete {{1}} foi decidida. Do saldo, {{2}} para o motorista e {{3}} de volta para quem contratou.
```

Exemplos: Salvador/BA → Feira de Santana/BA | R$ 400,00 | R$ 225,00

### fretai_ocorrencia_aberta

Vai para o suporte e para a outra parte do frete.

```text
Ocorrência no frete {{1}}. O que aconteceu: {{2}}. O suporte do Fretaí já foi avisado, e o saldo fica guardado até resolver.
```

Exemplos: Salvador/BA → Feira de Santana/BA | Quebra do veículo

### fretai_ocorrencia_resolvida

Vai também para o motorista.

```text
A ocorrência do frete {{1}} foi resolvida. Decisão: "{{2}}". Veja os detalhes no app do Fretaí.
```

Exemplos: Salvador/BA → Feira de Santana/BA | O pneu foi trocado e a viagem continua.

### fretai_empresa_aprovada

```text
O cadastro da sua empresa no Fretaí foi aprovado. Você já pode publicar fretes.
```

### fretai_empresa_recusada

```text
O cadastro da sua empresa no Fretaí não foi aprovado. Motivo: "{{1}}". Você pode pedir outra análise no app.
```

Exemplos: O CNPJ está baixado na Receita Federal.

## Para quem recebe a carga

### fretai_entrega

Troque o endereço pelo seu antes de colar: é onde a pessoa contesta, sem precisar de conta.

```text
Entrega do frete {{1}} registrada. Algo errado? Conteste até {{2}} com o código {{3}} em https://app.seudominio.com.br/contestar
```

Exemplos: Salvador/BA → Feira de Santana/BA | 15/03 às 14:30 | HK7M4PXR

## Para o suporte

### fretai_pix_parado

```text
Pix parado: {{1}} do frete {{2}}. Veja a fila de Pix parados no painel do Fretaí.
```

Exemplos: R$ 625,00 | Salvador/BA → Feira de Santana/BA

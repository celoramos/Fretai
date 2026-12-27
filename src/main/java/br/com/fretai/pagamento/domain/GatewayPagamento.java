package br.com.fretai.pagamento.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Porta para o PSP (provedor de pagamento). O Fretaí nunca toca no dinheiro:
 * pede a cobrança, é avisado pelo webhook e manda o PSP transferir.
 * <ul>
 *   <li>{@code FakeGatewayPagamento}: em memória, padrão em desenvolvimento e testes;</li>
 *   <li>{@code AsaasGatewayPagamento}: Asaas, só com o profile {@code asaas}; sandbox, até a produção ser liberada.</li>
 * </ul>
 */
public interface GatewayPagamento {

    /** Nome curto para gravar junto do pagamento (ex.: "fake", "asaas-sandbox"). */
    String nome();

    CobrancaPix criarCobrancaPix(NovaCobranca cobranca);

    /**
     * Uma exceção não garante que o Pix não saiu: a resposta pode ter se perdido. Antes de repetir, pergunte com
     * {@link #buscarTransferencia}.
     *
     * @throws TransferenciaRecusadaException se o PSP respondeu que não vai fazer: aí é certo que não saiu
     * @return id da transferência no PSP
     */
    String transferirPix(Transferencia transferencia);

    /**
     * Procura a transferência pedida com esta referência.
     *
     * @param desde quando o pedido foi feito, para o PSP não ter de olhar o histórico inteiro
     * @return vazio só quando é certo que ela não existe (na dúvida, lança exceção)
     */
    Optional<TransferenciaNoPsp> buscarTransferencia(String referencia, Instant desde);

    /** Cancela a cobrança ainda não paga, ou devolve o valor ao pagador se já foi paga. */
    void estornar(String cobrancaId);

    /**
     * Devolve ao pagador uma parte do que ele pagou. Como no {@link #transferirPix}, uma exceção não garante que não
     * saiu: antes de repetir, pergunte com {@link #buscarDevolucao}.
     *
     * @throws TransferenciaRecusadaException se o PSP respondeu que não vai fazer
     */
    void devolver(Devolucao devolucao);

    /** @return vazio só quando é certo que o PSP não conhece esta devolução (na dúvida, lança exceção) */
    Optional<TransferenciaNoPsp> buscarDevolucao(String cobrancaId, String referencia);

    /**
     * Confere a autenticidade do webhook e traduz para o formato do Fretaí.
     *
     * @return vazio para eventos que não interessam (ex.: cobrança criada)
     * @throws WebhookInvalidoException se a assinatura/token não confere
     */
    Optional<NotificacaoPagamento> lerWebhook(String corpo, Map<String, String> cabecalhos);

    /**
     * @param referencia id do pagamento no Fretaí; volta nos webhooks
     * @param documento  CPF ou CNPJ do pagador, só dígitos (CNPJ alfanumérico quando for o caso)
     */
    record NovaCobranca(String referencia, BigDecimal valor, LocalDate vencimento, String descricao,
                        String nomePagador, String documento, String emailPagador) {
    }

    /** @param qrCodeBase64 imagem PNG do QR Code em base64 */
    record CobrancaPix(String id, String copiaECola, String qrCodeBase64) {
    }

    /** @param referencia id do repasse no Fretaí, único por Pix */
    record Transferencia(String referencia, BigDecimal valor, String chavePix, String descricao) {
    }

    /** @param referencia id do repasse no Fretaí, único por devolução */
    record Devolucao(String referencia, String cobrancaId, BigDecimal valor) {
    }

    /**
     * Um dinheiro que o PSP mandou para alguém: a transferência ao motorista ou a devolução ao pagador.
     *
     * @param id          o do PSP; nulo na devolução, que não tem um lá
     * @param referencia  a que foi no pedido; nula se a transferência não nasceu no Fretaí
     * @param falhou      o PSP desistiu dela, e o dinheiro não saiu de lá
     * @param motivoFalha nulo se não falhou ou se o PSP não disse
     */
    record TransferenciaNoPsp(String id, String referencia, boolean falhou, String motivoFalha) {
    }

    enum TipoNotificacao {
        PAGAMENTO_CONFIRMADO,
        /** O valor inteiro voltou para o pagador. */
        PAGAMENTO_ESTORNADO,
        TRANSFERENCIA_CONCLUIDA,
        TRANSFERENCIA_FALHOU,
        /** Uma parte do valor voltou para o pagador, a pedido do Fretaí. */
        DEVOLUCAO_CONCLUIDA,
        DEVOLUCAO_FALHOU
    }

    /**
     * @param idEvento       chave de idempotência: o mesmo evento reenviado tem o mesmo id
     * @param cobrancaId     nulo no aviso de uma transferência
     * @param valor          quanto o PSP diz que a cobrança vale; nulo se ele não disse
     * @param transferencias o que aconteceu com a transferência do aviso, ou com as devoluções desta cobrança que o
     *                       Fretaí pediu
     */
    record NotificacaoPagamento(String idEvento, TipoNotificacao tipo, String cobrancaId, BigDecimal valor,
                                List<TransferenciaNoPsp> transferencias) {

        public static NotificacaoPagamento deCobranca(String idEvento, TipoNotificacao tipo, String cobrancaId,
                                                      BigDecimal valor) {
            return new NotificacaoPagamento(idEvento, tipo, cobrancaId, valor, List.of());
        }

        public static NotificacaoPagamento deTransferencia(String idEvento, TransferenciaNoPsp transferencia) {
            return new NotificacaoPagamento(idEvento, transferencia.falhou() ? TipoNotificacao.TRANSFERENCIA_FALHOU
                    : TipoNotificacao.TRANSFERENCIA_CONCLUIDA, null, null, List.of(transferencia));
        }
    }
}

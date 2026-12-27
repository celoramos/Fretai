package br.com.fretai.pagamento.infra;

import br.com.fretai.pagamento.domain.GatewayPagamento;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Com a produção do Asaas ligada, a aplicação não sobe num banco que tem pagamento de teste: o repasse automático
 * mandaria Pix de verdade ao motorista por um dinheiro que ninguém pagou.
 *
 * <p>É um {@link SmartInitializingSingleton} para conferir antes de os jobs de repasse começarem.
 */
@Component
@Profile("asaas")
class BancoSemDinheiroDeTeste implements SmartInitializingSingleton {

    private final GatewayPagamento gateway;
    private final PagamentoRepository pagamentos;

    BancoSemDinheiroDeTeste(GatewayPagamento gateway, PagamentoRepository pagamentos) {
        this.gateway = gateway;
        this.pagamentos = pagamentos;
    }

    @Override
    public void afterSingletonsInstantiated() {
        if (AsaasGatewayPagamento.PRODUCAO.equals(gateway.nome())
                && pagamentos.existsByGatewayNot(AsaasGatewayPagamento.PRODUCAO)) {
            throw new IllegalStateException("O banco tem pagamentos feitos com dinheiro de teste, e o Asaas está em produção: "
                    + "o repasse deles sairia em Pix de verdade. Comece com o banco vazio (deploy/README.md, \"Dinheiro de verdade\").");
        }
    }
}

package br.com.fretai.pagamento.application;

import br.com.fretai.frete.domain.Frete;

/**
 * Quem contratou, como o PSP pede para emitir a cobrança.
 *
 * @param documento CPF ou CNPJ, só dígitos
 * @param email     nulo para empresa
 */
record Pagador(String nome, String documento, String email) {

    static Pagador de(Frete f) {
        return f.getEmpresa() != null
                ? new Pagador(f.getEmpresa().getRazaoSocial(), f.getEmpresa().getCnpj(), null)
                : new Pagador(f.getCliente().getNome(), f.getCliente().getCpf(), f.getCliente().getEmail());
    }
}

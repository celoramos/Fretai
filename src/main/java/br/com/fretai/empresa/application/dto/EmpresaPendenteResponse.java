package br.com.fretai.empresa.application.dto;

import br.com.fretai.empresa.domain.Empresa;
import br.com.fretai.empresa.domain.TipoEmpresa;
import br.com.fretai.empresa.domain.UsuarioEmpresa;
import java.time.Instant;
import java.util.UUID;

/**
 * Empresa na fila do administrador. Junta o que veio da Receita com quem fez o cadastro, para ele conferir com a
 * própria empresa se a pessoa é de lá. O CPF vai mascarado.
 */
public record EmpresaPendenteResponse(UUID id, String cnpj, String razaoSocial, String nomeFantasia, TipoEmpresa tipo,
                                      String telefone, Responsavel responsavel, Instant naFilaDesde) {

    public record Responsavel(String nome, String cpfMascarado, String email, String telefone) {
    }

    public static EmpresaPendenteResponse de(UsuarioEmpresa conta) {
        Empresa empresa = conta.getEmpresa();
        return new EmpresaPendenteResponse(empresa.getId(), empresa.getCnpj(), empresa.getRazaoSocial(),
                empresa.getNomeFantasia(), empresa.getTipo(), empresa.getTelefone(),
                new Responsavel(conta.getNome(), conta.getCpfMascarado(), conta.getEmail(), conta.getTelefone()),
                empresa.getSituacaoEm());
    }
}

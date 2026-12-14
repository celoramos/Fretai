package br.com.fretai.frete.application.dto;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.Ocorrencia;
import br.com.fretai.frete.domain.TipoOcorrencia;
import br.com.fretai.shared.seguranca.Papel;
import java.time.Instant;
import java.util.UUID;

/**
 * Uma ocorrência como as partes do frete a veem.
 *
 * @param contato só na fila do suporte: quem está no frete e o telefone de cada um
 */
public record OcorrenciaResponse(UUID id, UUID freteId, TipoOcorrencia tipo, String rotulo, String descricao,
                                 Papel abertaPor, Instant abertaEm, Double latitude, Double longitude,
                                 Instant resolvidaEm, String resolucao, Contato contato) {

    public record Contato(String coleta, String entrega, String motorista, String telefoneMotorista,
                          String contratante, String telefoneContratante) {
    }

    public static OcorrenciaResponse de(Ocorrencia o) {
        return de(o, null);
    }

    public static OcorrenciaResponse paraSuporte(Ocorrencia o) {
        Frete f = o.getFrete();
        boolean empresa = f.getEmpresa() != null;
        return de(o, new Contato(
                f.getPontoColeta().getCidade() + "/" + f.getPontoColeta().getUf(),
                f.getPontoEntrega().getCidade() + "/" + f.getPontoEntrega().getUf(),
                f.getMotorista() == null ? null : f.getMotorista().getNome(),
                f.getMotorista() == null ? null : f.getMotorista().getTelefone(),
                empresa ? nomeDaEmpresa(f) : f.getCliente().getNome(),
                empresa ? f.getEmpresa().getTelefone() : f.getCliente().getTelefone()));
    }

    private static String nomeDaEmpresa(Frete f) {
        String fantasia = f.getEmpresa().getNomeFantasia();
        return fantasia != null ? fantasia : f.getEmpresa().getRazaoSocial();
    }

    private static OcorrenciaResponse de(Ocorrencia o, Contato contato) {
        return new OcorrenciaResponse(o.getId(), o.getFrete().getId(), o.getTipo(), o.getTipo().rotulo(),
                o.getDescricao(), o.getPapelDeQuemAbriu(), o.getAbertaEm(), o.getLatitude(), o.getLongitude(),
                o.getResolvidaEm(), o.getResolucao(), contato);
    }
}

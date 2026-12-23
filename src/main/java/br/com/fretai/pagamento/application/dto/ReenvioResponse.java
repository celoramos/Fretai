package br.com.fretai.pagamento.application.dto;

import br.com.fretai.pagamento.domain.Repasse;
import br.com.fretai.pagamento.domain.StatusRepasse;

/**
 * @param status EM_ENVIO quando o PSP não respondeu: o job retoma sozinho
 * @param motivo o que o PSP disse, se recusou na hora
 */
public record ReenvioResponse(StatusRepasse status, String motivo) {

    public static ReenvioResponse de(Repasse r) {
        return new ReenvioResponse(r.getStatus(), r.getMotivoFalha());
    }
}

package br.com.fretai.identidade.infra;

import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.VerificadorFacial;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Verificador de mentira, para rodar sem o serviço de rosto. Aprova todo mundo, ou reprova todo mundo com
 * {@code fretai.rosto.fake.aprovar=false}, para ver o caminho da revisão. Só existe nos profiles dev e test:
 * fora deles, um deploy que esquecesse FRETAI_ROSTO_PROVEDOR aprovaria qualquer rosto sem aviso.
 */
@Component
@Profile("dev | test")
@ConditionalOnProperty(name = "fretai.rosto.provedor", havingValue = "fake", matchIfMissing = true)
public class FakeVerificadorFacial implements VerificadorFacial {

    /** Oito floats quaisquer: o tamanho importa, o valor não. */
    private static final byte[] EMBEDDING = {
            0, 0, (byte) 0x80, 0x3F, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0};

    private final boolean aprovar;

    public FakeVerificadorFacial(@Value("${fretai.rosto.fake.aprovar:true}") boolean aprovar) {
        this.aprovar = aprovar;
    }

    @Override
    public String provedor() {
        return "fake";
    }

    @Override
    public ResultadoRosto conferirComImagem(List<byte[]> quadros, byte[] referencia) {
        return resultado();
    }

    @Override
    public ResultadoRosto conferirComEmbedding(List<byte[]> quadros, byte[] embedding) {
        return resultado();
    }

    private ResultadoRosto resultado() {
        return new ResultadoRosto(true, true, 0.99, aprovar ? 0.99 : 0.10, EMBEDDING.clone());
    }
}

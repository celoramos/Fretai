package br.com.fretai.identidade.application;

import br.com.fretai.arquivo.domain.TipoArquivo;
import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.shared.exception.RegraNegocioException;
import java.util.List;

/** O que vale para toda selfie, no cadastro e na saída: as fotos que entram e quando o rosto bate. */
final class FotosDoRosto {

    /** O front tira três quadros seguidos da selfie: a prova de vida olha todos. */
    static final int QUADROS = 3;

    private FotosDoRosto() {
    }

    /** Só JPEG ou PNG, reconhecidos pelos primeiros bytes. */
    static TipoArquivo exigirImagem(byte[] conteudo, String oQue, long tamanhoMaximo) {
        if (conteudo.length == 0 || conteudo.length > tamanhoMaximo) {
            throw new RegraNegocioException(oQue + " deve ter até " + tamanhoMaximo / (1024 * 1024) + " MB.");
        }
        return TipoArquivo.detectar(conteudo)
                .filter(t -> t == TipoArquivo.JPEG || t == TipoArquivo.PNG)
                .orElseThrow(() -> new RegraNegocioException(oQue + " precisa ser uma foto JPEG ou PNG."));
    }

    /** @return o formato do primeiro quadro, que é o guardado quando a selfie vai para a revisão */
    static TipoArquivo exigirQuadros(List<byte[]> quadros, long tamanhoMaximo) {
        if (quadros.size() != QUADROS) {
            throw new RegraNegocioException("Envie os " + QUADROS + " quadros da selfie.");
        }
        quadros.forEach(q -> exigirImagem(q, "A selfie", tamanhoMaximo));
        return exigirImagem(quadros.getFirst(), "A selfie", tamanhoMaximo);
    }

    /** Rosto achado nos dois lados, vivo em todos os quadros e parecido o bastante. */
    static boolean bate(ResultadoRosto medida, double limiarSimilaridade, double limiarVida) {
        return medida.rostoEncontrado() && medida.vivo() && medida.confiancaVida() >= limiarVida
                && medida.similaridade() != null && medida.similaridade() >= limiarSimilaridade;
    }
}

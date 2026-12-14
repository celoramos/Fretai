package br.com.fretai.identidade.domain;

import java.util.List;

/**
 * Porta de saída para medir rostos. Duas implementações:
 * <ul>
 *   <li>{@code FakeVerificadorFacial} (padrão): responde sem modelo nenhum, para desenvolver e testar;</li>
 *   <li>{@code UnifaceVerificadorFacial}: o serviço Python de {@code servicos/rosto}, com
 *       {@code fretai.rosto.provedor=uniface}.</li>
 * </ul>
 * Serviço fora do ar vira {@code ServicoExternoIndisponivelException}.
 */
public interface VerificadorFacial {

    /** Gravado junto do resultado, para saber depois quem mediu. */
    String provedor();

    /** Cadastro: a selfie contra a foto da CNH. */
    ResultadoRosto conferirComImagem(List<byte[]> quadros, byte[] referencia);

    /** Saída: a selfie contra o rosto guardado no cadastro. */
    ResultadoRosto conferirComEmbedding(List<byte[]> quadros, byte[] embedding);
}

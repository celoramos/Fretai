package br.com.fretai.identidade.infra;

import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import br.com.fretai.shared.infra.RestClients;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Cliente do serviço de rosto ({@code servicos/rosto}), que roda o uniface. Ele só mede; a decisão fica no
 * caso de uso. As imagens vão como arquivos com nome, senão o FastAPI as lê como campo de texto.
 */
@Component
@ConditionalOnProperty(name = "fretai.rosto.provedor", havingValue = "uniface")
public class UnifaceVerificadorFacial implements VerificadorFacial {

    private static final Logger log = LoggerFactory.getLogger(UnifaceVerificadorFacial.class);
    private static final String TITULO = "Conferência facial indisponível";

    private final RestClient restClient;

    public UnifaceVerificadorFacial(@Value("${fretai.rosto.url}") String url,
                                    @Value("${fretai.rosto.token}") String token,
                                    @Value("${fretai.rosto.timeout}") Duration timeout) {
        this.restClient = RestClients.comTimeout(url, timeout).defaultHeader("X-Rosto-Token", token).build();
    }

    @Override
    public String provedor() {
        return "uniface";
    }

    @Override
    public ResultadoRosto conferirComImagem(List<byte[]> quadros, byte[] referencia) {
        MultiValueMap<String, Object> partes = comQuadros(quadros);
        partes.add("referencia_imagem", arquivo(referencia, "cnh"));
        return enviar(partes);
    }

    @Override
    public ResultadoRosto conferirComEmbedding(List<byte[]> quadros, byte[] embedding) {
        MultiValueMap<String, Object> partes = comQuadros(quadros);
        partes.add("referencia_embedding", Base64.getEncoder().encodeToString(embedding));
        return enviar(partes);
    }

    private ResultadoRosto enviar(MultiValueMap<String, Object> partes) {
        Resposta resposta;
        try {
            resposta = restClient.post().uri("/v1/conferir")
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(partes)
                    .retrieve()
                    .body(Resposta.class);
        } catch (RestClientException e) {
            log.warn("Serviço de rosto falhou: {}", e.getMessage());
            throw indisponivel(e);
        }
        if (resposta == null) {
            throw indisponivel(null);
        }
        try {
            return new ResultadoRosto(resposta.rostoEncontrado(), resposta.vivo(), resposta.confiancaVida(),
                    resposta.similaridade(),
                    resposta.embedding() == null ? null : Base64.getDecoder().decode(resposta.embedding()));
        } catch (IllegalArgumentException e) {
            log.warn("Serviço de rosto devolveu um embedding que não é base64.");
            throw indisponivel(e);
        }
    }

    private static ServicoExternoIndisponivelException indisponivel(Throwable causa) {
        return new ServicoExternoIndisponivelException(TITULO,
                "A conferência facial está fora do ar. Tente de novo em alguns minutos.", causa);
    }

    private static MultiValueMap<String, Object> comQuadros(List<byte[]> quadros) {
        MultiValueMap<String, Object> partes = new LinkedMultiValueMap<>();
        for (int i = 0; i < quadros.size(); i++) {
            partes.add("quadros", arquivo(quadros.get(i), "quadro-" + (i + 1)));
        }
        return partes;
    }

    private static ByteArrayResource arquivo(byte[] conteudo, String nome) {
        return new ByteArrayResource(conteudo) {
            @Override
            public String getFilename() {
                return nome;
            }
        };
    }

    record Resposta(boolean rostoEncontrado, boolean vivo, double confiancaVida, Double similaridade,
                    String embedding) {
    }
}

package br.com.fretai.identidade.application;

import br.com.fretai.arquivo.domain.ArmazenamentoArquivos;
import br.com.fretai.arquivo.domain.TipoArquivo;
import br.com.fretai.identidade.application.dto.SituacaoIdentidadeResponse;
import br.com.fretai.identidade.domain.CofreBiometria;
import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.StatusIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.shared.exception.ConflitoException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.MotoristaRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cadastro facial: a selfie com prova de vida contra a foto da CNH. O verificador mede; a decisão é daqui,
 * com os limiares de {@code fretai.rosto}. Rosto que não bate não é recusado na hora: vai para um administrador.
 */
@Service
public class IdentidadeService {

    /** O front tira três quadros seguidos da selfie: a prova de vida olha todos. */
    static final int QUADROS = 3;

    private final VerificacaoIdentidadeRepository verificacoes;
    private final MotoristaRepository motoristas;
    private final VerificadorFacial verificador;
    private final CofreBiometria cofre;
    private final ArmazenamentoArquivos armazenamento;
    private final double limiarCadastro;
    private final double limiarVida;
    private final long tamanhoMaximo;

    public IdentidadeService(VerificacaoIdentidadeRepository verificacoes, MotoristaRepository motoristas,
                             VerificadorFacial verificador, CofreBiometria cofre, ArmazenamentoArquivos armazenamento,
                             @Value("${fretai.rosto.limiar-cadastro}") double limiarCadastro,
                             @Value("${fretai.rosto.limiar-vida}") double limiarVida,
                             @Value("${fretai.arquivos.tamanho-maximo-bytes}") long tamanhoMaximo) {
        this.verificacoes = verificacoes;
        this.motoristas = motoristas;
        this.verificador = verificador;
        this.cofre = cofre;
        this.armazenamento = armazenamento;
        this.limiarCadastro = limiarCadastro;
        this.limiarVida = limiarVida;
        this.tamanhoMaximo = tamanhoMaximo;
    }

    @Transactional
    public SituacaoIdentidadeResponse enviar(UUID motoristaId, byte[] cnh, List<byte[]> quadros) {
        Motorista motorista = motoristas.findById(motoristaId).filter(Motorista::isAtivo)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Motorista não encontrado."));
        verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(motorista.getId())
                .filter(v -> v.getStatus() != StatusIdentidade.RECUSADA)
                .ifPresent(v -> {
                    throw new ConflitoException(v.getStatus() == StatusIdentidade.APROVADA
                            ? "Seu rosto já foi conferido."
                            : "Seu cadastro facial já está em revisão. Espere a resposta.");
                });
        if (quadros.size() != QUADROS) {
            throw new RegraNegocioException("Envie os " + QUADROS + " quadros da selfie.");
        }
        TipoArquivo formatoCnh = imagem(cnh, "A foto da CNH");
        TipoArquivo formatoSelfie = imagem(quadros.getFirst(), "A selfie");
        quadros.forEach(q -> imagem(q, "A selfie"));

        // Serviço fora do ar estoura aqui (503), antes de gravar qualquer coisa.
        ResultadoRosto medida = verificador.conferirComImagem(quadros, cnh);
        if (medida.embedding() == null) {
            throw new RegraNegocioException("Não achamos seu rosto na selfie. Tire de novo, de frente e com luz.");
        }

        String chaveCnh = chave(motoristaId, "cnh", formatoCnh);
        armazenamento.salvar(chaveCnh, cnh, formatoCnh.getContentType());
        String rosto = cofre.cifrar(medida.embedding());
        VerificacaoIdentidade verificacao;
        if (aprovada(medida)) {
            verificacao = VerificacaoIdentidade.aprovada(motoristaId, medida.similaridade(), medida.confiancaVida(),
                    verificador.provedor(), chaveCnh, rosto);
        } else {
            String chaveSelfie = chave(motoristaId, "selfie", formatoSelfie);
            armazenamento.salvar(chaveSelfie, quadros.getFirst(), formatoSelfie.getContentType());
            verificacao = VerificacaoIdentidade.emRevisao(motoristaId, medida.similaridade(), medida.confiancaVida(),
                    verificador.provedor(), chaveCnh, chaveSelfie, rosto);
        }
        return SituacaoIdentidadeResponse.de(verificacoes.save(verificacao));
    }

    @Transactional(readOnly = true)
    public SituacaoIdentidadeResponse situacao(UUID motoristaId) {
        return verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(motoristaId)
                .map(SituacaoIdentidadeResponse::de)
                .orElse(SituacaoIdentidadeResponse.NENHUMA);
    }

    private boolean aprovada(ResultadoRosto medida) {
        return medida.rostoEncontrado() && medida.vivo() && medida.confiancaVida() >= limiarVida
                && medida.similaridade() != null && medida.similaridade() >= limiarCadastro;
    }

    /** Só JPEG ou PNG, reconhecidos pelos primeiros bytes. */
    private TipoArquivo imagem(byte[] conteudo, String oQue) {
        if (conteudo.length == 0 || conteudo.length > tamanhoMaximo) {
            throw new RegraNegocioException(oQue + " deve ter até " + tamanhoMaximo / (1024 * 1024) + " MB.");
        }
        return TipoArquivo.detectar(conteudo)
                .filter(t -> t == TipoArquivo.JPEG || t == TipoArquivo.PNG)
                .orElseThrow(() -> new RegraNegocioException(oQue + " precisa ser uma foto JPEG ou PNG."));
    }

    /** Nada que vem do usuário vira caminho. */
    private static String chave(UUID motoristaId, String tipo, TipoArquivo formato) {
        return "identidade/%s/%s-%s.%s".formatted(motoristaId, UUID.randomUUID(), tipo, formato.getExtensao());
    }
}

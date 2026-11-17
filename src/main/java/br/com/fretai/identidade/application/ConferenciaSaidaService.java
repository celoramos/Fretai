package br.com.fretai.identidade.application;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.identidade.application.dto.ConferenciaSaidaResponse;
import br.com.fretai.identidade.application.dto.SituacaoSaidaResponse;
import br.com.fretai.identidade.domain.CofreBiometria;
import br.com.fretai.identidade.domain.ConferenciaSaida;
import br.com.fretai.identidade.domain.ConferenciaSaidaRepository;
import br.com.fretai.identidade.domain.EventosIdentidade;
import br.com.fretai.identidade.domain.ResultadoRosto;
import br.com.fretai.identidade.domain.StatusIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidade;
import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import br.com.fretai.identidade.domain.VerificadorFacial;
import br.com.fretai.shared.exception.AcessoNegadoException;
import br.com.fretai.shared.exception.IdentidadeNecessariaException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.exception.ServicoExternoIndisponivelException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A selfie da saída, nos fretes em que o contratante pediu: comparada com o rosto do cadastro. Não bateu, ou o
 * serviço caiu, a saída fica travada e o contratante, que está no pátio, pode liberar na mão.
 */
@Service
public class ConferenciaSaidaService {

    private static final Logger log = LoggerFactory.getLogger(ConferenciaSaidaService.class);

    private final FreteRepository fretes;
    private final VerificacaoIdentidadeRepository verificacoes;
    private final ConferenciaSaidaRepository conferencias;
    private final VerificadorFacial verificador;
    private final CofreBiometria cofre;
    private final ApplicationEventPublisher eventos;
    private final double limiarSaida;
    private final double limiarVida;
    private final int tentativas;
    private final Duration janela;
    private final long tamanhoMaximo;

    public ConferenciaSaidaService(FreteRepository fretes, VerificacaoIdentidadeRepository verificacoes,
                                   ConferenciaSaidaRepository conferencias, VerificadorFacial verificador,
                                   CofreBiometria cofre, ApplicationEventPublisher eventos,
                                   @Value("${fretai.rosto.limiar-saida}") double limiarSaida,
                                   @Value("${fretai.rosto.limiar-vida}") double limiarVida,
                                   @Value("${fretai.rosto.tentativas}") int tentativas,
                                   @Value("${fretai.rosto.janela-tentativas}") Duration janela,
                                   @Value("${fretai.arquivos.tamanho-maximo-bytes}") long tamanhoMaximo) {
        this.fretes = fretes;
        this.verificacoes = verificacoes;
        this.conferencias = conferencias;
        this.verificador = verificador;
        this.cofre = cofre;
        this.eventos = eventos;
        this.limiarSaida = limiarSaida;
        this.limiarVida = limiarVida;
        this.tentativas = tentativas;
        this.janela = janela;
        this.tamanhoMaximo = tamanhoMaximo;
    }

    @Transactional
    public ConferenciaSaidaResponse conferir(UUID freteId, List<byte[]> quadros, UsuarioLogado quem) {
        Frete frete = carregar(freteId);
        if (!frete.ehMotoristaDoFrete(quem)) {
            throw new AcessoNegadoException("Só o motorista do frete tira a selfie da saída.");
        }
        if (!frete.isExigirRostoNaSaida()) {
            throw new RegraNegocioException("Este frete não pede a conferência do rosto na saída.");
        }
        if (frete.getStatus() != StatusFrete.ACEITO) {
            throw new RegraNegocioException("A selfie da saída é tirada com o frete aceito, antes de iniciar a viagem.");
        }
        VerificacaoIdentidade identidade = verificacoes.findFirstByMotoristaIdOrderByCriadoEmDesc(quem.id())
                .filter(v -> v.getStatus() == StatusIdentidade.APROVADA && v.getEmbeddingCifrado() != null)
                .orElseThrow(() -> new IdentidadeNecessariaException(IdentidadeNecessariaException.PARA_O_MOTORISTA));
        FotosDoRosto.exigirQuadros(quadros, tamanhoMaximo);
        long feitas = feitasNaJanela(freteId, quem.id());
        if (feitas >= tentativas) {
            throw new RegraNegocioException("Já foram " + tentativas + " tentativas. Espere alguns minutos ou peça "
                    + "para o contratante liberar a saída.");
        }
        boolean primeiraFalha = !conferencias.existsByFreteIdAndAprovadaFalse(freteId);

        ConferenciaSaida conferencia = conferencias.save(medir(freteId, quem.id(), quadros, identidade));
        if (!conferencia.isAprovada() && primeiraFalha) {
            eventos.publishEvent(new EventosIdentidade.SaidaNaoConferida(freteId, quem.id()));
        }
        return new ConferenciaSaidaResponse(conferencia.isAprovada(), conferencia.isFalhaTecnica(),
                (int) Math.max(0, tentativas - feitas - 1));
    }

    @Transactional(readOnly = true)
    public SituacaoSaidaResponse situacao(UUID freteId, UsuarioLogado quem) {
        Frete frete = carregar(freteId);
        if (!quem.isAdmin() && !frete.ehContratante(quem) && !frete.ehMotoristaDoFrete(quem)) {
            throw new AcessoNegadoException("Só quem participa do frete vê a conferência da saída.");
        }
        long feitas = frete.getMotorista() == null ? 0 : feitasNaJanela(freteId, frete.getMotorista().getId());
        return new SituacaoSaidaResponse(frete.isExigirRostoNaSaida(), conferencias.existsByFreteIdAndAprovadaTrue(freteId),
                conferencias.existsByFreteIdAndAprovadaFalse(freteId), (int) Math.max(0, tentativas - feitas));
    }

    /** Serviço fora do ar, ou rosto guardado que não abre mais, vira falha técnica: o contratante libera. */
    private ConferenciaSaida medir(UUID freteId, UUID motoristaId, List<byte[]> quadros,
                                   VerificacaoIdentidade identidade) {
        try {
            ResultadoRosto medida = verificador.conferirComEmbedding(quadros,
                    cofre.decifrar(identidade.getEmbeddingCifrado()));
            return ConferenciaSaida.medida(freteId, motoristaId, FotosDoRosto.bate(medida, limiarSaida, limiarVida),
                    medida.similaridade(), medida.confiancaVida());
        } catch (ServicoExternoIndisponivelException e) {
            return ConferenciaSaida.falhaTecnica(freteId, motoristaId);
        } catch (IllegalStateException e) {
            log.error("O rosto do cadastro do motorista {} não abre com a chave atual.", motoristaId, e);
            return ConferenciaSaida.falhaTecnica(freteId, motoristaId);
        }
    }

    private long feitasNaJanela(UUID freteId, UUID motoristaId) {
        return conferencias.countByFreteIdAndMotoristaIdAndCriadoEmAfter(freteId, motoristaId,
                Instant.now().minus(janela));
    }

    private Frete carregar(UUID freteId) {
        return fretes.findById(freteId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Frete não encontrado."));
    }
}

package br.com.fretai.frete.application;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.MediaPrecoRota;
import br.com.fretai.precificacao.application.PrecificacaoService;
import br.com.fretai.precificacao.domain.AvaliacaoPreco;
import br.com.fretai.precificacao.domain.PisoMinimo;
import br.com.fretai.veiculo.domain.Veiculo;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Junta o que o frete sabe (valor, distância, UFs, tipo de carga, eixos) com a
 * média de fretes parecidos e pede ao módulo de precificação o piso e os alertas.
 * <p>
 * Com {@code fretai.preco.bloquear-abaixo-do-piso}, valor abaixo do piso não publica, não recebe
 * proposta e não fecha: a exceção desfaz a transação de quem chamou. Tabela de exemplo não bloqueia.
 */
@Component
public class AvaliacaoPrecoFrete {

    private final FreteRepository freteRepository;
    private final PrecificacaoService precificacao;
    private final boolean bloquearAbaixoDoPiso;

    public AvaliacaoPrecoFrete(FreteRepository freteRepository, PrecificacaoService precificacao,
                               @Value("${fretai.preco.bloquear-abaixo-do-piso}") boolean bloquearAbaixoDoPiso) {
        this.freteRepository = freteRepository;
        this.precificacao = precificacao;
        this.bloquearAbaixoDoPiso = bloquearAbaixoDoPiso;
    }

    public void avaliar(Frete frete) {
        BigDecimal km = frete.getDistanciaKm();
        MediaPrecoRota media = mediaDaRota(frete, km);
        AvaliacaoPreco avaliacao = precificacao.avaliar(frete.valorEmAvaliacao(), frete.getTipoCargaAntt(),
                frete.eixosParaPiso(), km, media == null ? null : media.mediaPorKm(),
                media == null ? 0 : Objects.requireNonNullElse(media.amostras(), 0L));
        exigirPiso(frete.valorEmAvaliacao(), avaliacao.piso());
        frete.registrarAvaliacaoPreco(avaliacao);
    }

    /** Proposta com outro valor e, talvez, outro caminhão: confere o piso antes de ela chegar ao outro lado. */
    public void conferirProposta(Frete frete, BigDecimal valor, Veiculo veiculo) {
        if (valor == null || frete.getTipoCargaAntt() == null || frete.getDistanciaKm() == null) {
            return;
        }
        precificacao.piso(frete.getTipoCargaAntt(), frete.eixosParaPiso(veiculo), frete.getDistanciaKm())
                .ifPresent(piso -> exigirPiso(valor, piso));
    }

    private void exigirPiso(BigDecimal valor, PisoMinimo piso) {
        if (bloquearAbaixoDoPiso && valor != null && piso != null && !piso.coeficientesDeExemplo()
                && valor.compareTo(piso.valor()) < 0) {
            throw new ValorAbaixoDoPisoException(valor, piso);
        }
    }

    private MediaPrecoRota mediaDaRota(Frete frete, BigDecimal km) {
        String ufOrigem = frete.getPontoColeta().getUf();
        String ufDestino = frete.getPontoEntrega().getUf();
        if (km == null || km.signum() <= 0 || ufOrigem == null || ufDestino == null) {
            return null;
        }
        BigDecimal tolerancia = BigDecimal.valueOf(precificacao.toleranciaDistancia());
        BigDecimal minimo = km.multiply(BigDecimal.ONE.subtract(tolerancia));
        BigDecimal maximo = km.multiply(BigDecimal.ONE.add(tolerancia));
        // Frete ainda não salvo não tem id; um id que não existe faz o filtro não excluir ninguém.
        UUID ignorar = frete.getId() != null ? frete.getId() : UUID.randomUUID();
        return freteRepository.mediaDaRota(ufOrigem, ufDestino, minimo, maximo,
                Instant.now().minus(precificacao.janelaMedia()), ignorar);
    }
}

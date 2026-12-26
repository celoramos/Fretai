package br.com.fretai.frete.application;

import br.com.fretai.endereco.domain.Coordenadas;
import br.com.fretai.endereco.domain.Endereco;
import br.com.fretai.endereco.domain.EnderecoGateway;
import br.com.fretai.endereco.domain.GeocodificacaoGateway;
import br.com.fretai.frete.application.dto.PreviaFreteRequest;
import br.com.fretai.frete.application.dto.PreviaFreteResponse;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.precificacao.application.PrecificacaoService;
import br.com.fretai.precificacao.domain.PisoMinimo;
import br.com.fretai.rota.domain.Rota;
import br.com.fretai.rota.domain.RotaGateway;
import java.util.Objects;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Distância e piso antes de publicar, com as mesmas contas do frete publicado. Não grava nada.
 *
 * <p>Sem {@code @Transactional} de propósito: CEP, mapa e rota são chamadas externas, e só a leitura da tabela
 * de piso (no fim, em transação própria) usa o banco. O ponto sai do CEP, sem o número: pedir a cada tecla do
 * número gastaria a fila de uma consulta por segundo do mapa, e a diferença é de quadras.
 */
@Service
public class PreviaFreteService {

    private final EnderecoGateway enderecoGateway;
    private final GeocodificacaoGateway geocodificacaoGateway;
    private final RotaGateway rotaGateway;
    private final PrecificacaoService precificacao;

    public PreviaFreteService(EnderecoGateway enderecoGateway, GeocodificacaoGateway geocodificacaoGateway,
                              RotaGateway rotaGateway, PrecificacaoService precificacao) {
        this.enderecoGateway = enderecoGateway;
        this.geocodificacaoGateway = geocodificacaoGateway;
        this.rotaGateway = rotaGateway;
        this.precificacao = precificacao;
    }

    public PreviaFreteResponse calcular(PreviaFreteRequest request) {
        Endereco coleta = enderecoGateway.buscarPorCep(request.coletaCep());
        Endereco entrega = enderecoGateway.buscarPorCep(request.entregaCep());
        Rota rota = rota(coleta, entrega).orElse(null);
        PisoMinimo piso = rota == null ? null : precificacao.piso(request.tipoCargaAntt(),
                Frete.eixosDoMenorAceito(request.veiculosAceitos()), rota.distanciaKm()).orElse(null);
        return PreviaFreteResponse.de(coleta, entrega, rota, piso);
    }

    private Optional<Rota> rota(Endereco coleta, Endereco entrega) {
        Optional<Coordenadas> origem = geocodificacaoGateway.localizar(coleta, null);
        // Sem uma das pontas não há distância: a segunda consulta ao mapa seria à toa.
        if (origem.isEmpty()) {
            return Optional.empty();
        }
        boolean mesmaCidade = Objects.equals(coleta.localidade(), entrega.localidade())
                && Objects.equals(coleta.uf(), entrega.uf());
        return geocodificacaoGateway.localizar(entrega, null)
                .filter(destino -> origem.get().medeAte(destino, mesmaCidade))
                .map(destino -> rotaGateway.calcular(origem.get(), destino));
    }
}

package br.com.fretai.frete.application;

import br.com.fretai.endereco.domain.Coordenadas;
import br.com.fretai.frete.application.dto.ChegadaRequest;
import br.com.fretai.frete.application.dto.FreteResponse;
import br.com.fretai.frete.domain.Autor;
import br.com.fretai.frete.domain.Estadia;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.shared.exception.AcessoNegadoException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** O cronômetro da estadia: o motorista marca, pelo GPS, que chegou à coleta ou à entrega. */
@Service
public class EstadiaService {

    private final FreteRepository freteRepository;
    private final Estadia.Condicoes condicoes;

    public EstadiaService(FreteRepository freteRepository,
                          @Value("${fretai.estadia.valor-tonelada-hora}") BigDecimal valorToneladaHora,
                          @Value("${fretai.estadia.franquia-horas}") int franquiaHoras,
                          @Value("${fretai.estadia.raio-maximo-km}") double raioMaximoKm) {
        this.freteRepository = freteRepository;
        this.condicoes = new Estadia.Condicoes(valorToneladaHora, franquiaHoras, raioMaximoKm);
    }

    @Transactional
    public FreteResponse registrarChegada(UUID freteId, ChegadaRequest request, UsuarioLogado quem) {
        Frete frete = freteRepository.findById(freteId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Frete não encontrado."));
        // Nem o administrador marca por ele: a chegada vale pelo GPS de quem está no endereço.
        if (!frete.ehMotoristaDoFrete(quem)) {
            throw new AcessoNegadoException("Só o motorista do frete marca a chegada.");
        }
        frete.registrarChegada(new Coordenadas(request.latitude(), request.longitude()), condicoes, Autor.de(quem));
        return FreteResponse.de(freteRepository.saveAndFlush(frete));
    }
}

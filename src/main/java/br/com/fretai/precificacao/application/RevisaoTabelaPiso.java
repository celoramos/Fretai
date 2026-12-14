package br.com.fretai.precificacao.application;

import br.com.fretai.precificacao.application.dto.DieselObservadoRequest;
import br.com.fretai.precificacao.application.dto.NormaPisoRequest;
import br.com.fretai.precificacao.domain.NormaPiso;
import br.com.fretai.precificacao.domain.NormaPisoRepository;
import br.com.fretai.precificacao.domain.SituacaoTabelaPiso;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Mantém a tabela de piso em dia: registra de qual norma vieram os coeficientes, recebe o preço do
 * diesel da ANP e diz se a tabela venceu (revisão semestral de 20/01 e 20/07) ou se o diesel já
 * variou 5% desde ela.
 */
@Service
public class RevisaoTabelaPiso {

    /** As datas da lei são do calendário brasileiro, não do UTC do servidor. */
    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

    private final NormaPisoRepository normas;
    private final Clock relogio;

    @Autowired
    public RevisaoTabelaPiso(NormaPisoRepository normas) {
        this(normas, Clock.system(BRASILIA));
    }

    RevisaoTabelaPiso(NormaPisoRepository normas, Clock relogio) {
        this.normas = normas;
        this.relogio = relogio;
    }

    @Transactional(readOnly = true)
    public SituacaoTabelaPiso situacao() {
        return norma().situacao(LocalDate.now(relogio));
    }

    @Transactional
    public SituacaoTabelaPiso registrarNorma(NormaPisoRequest r) {
        NormaPiso norma = norma();
        norma.trocar(r.norma(), r.vigenteDesde(), r.dieselReferencia());
        return norma.situacao(LocalDate.now(relogio));
    }

    @Transactional
    public SituacaoTabelaPiso observarDiesel(DieselObservadoRequest r) {
        NormaPiso norma = norma();
        norma.observarDiesel(r.preco(), r.data());
        return norma.situacao(LocalDate.now(relogio));
    }

    private NormaPiso norma() {
        return normas.findById(NormaPiso.ID)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Nenhuma norma da ANTT registrada."));
    }
}

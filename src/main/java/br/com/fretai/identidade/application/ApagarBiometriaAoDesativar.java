package br.com.fretai.identidade.application;

import br.com.fretai.identidade.domain.VerificacaoIdentidadeRepository;
import br.com.fretai.usuario.domain.MotoristaDesativado;
import java.util.List;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Motorista desativou a conta: a selfie (se estava em revisão) e o rosto guardado saem. Ficam o resultado, as
 * notas e a CNH, como os outros documentos. Roda na mesma transação da desativação: ou as duas valem, ou nenhuma.
 */
@Component
class ApagarBiometriaAoDesativar {

    private final VerificacaoIdentidadeRepository verificacoes;
    private final ArquivosDoRosto arquivos;

    ApagarBiometriaAoDesativar(VerificacaoIdentidadeRepository verificacoes, ArquivosDoRosto arquivos) {
        this.verificacoes = verificacoes;
        this.arquivos = arquivos;
    }

    @EventListener
    public void motoristaDesativado(MotoristaDesativado evento) {
        List<String> apagar = verificacoes.findByMotoristaId(evento.motoristaId()).stream()
                .flatMap(v -> v.apagarBiometria().stream())
                .toList();
        arquivos.apagarDepoisDoCommit(apagar);
    }
}

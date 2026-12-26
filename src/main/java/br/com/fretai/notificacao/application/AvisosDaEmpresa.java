package br.com.fretai.notificacao.application;

import br.com.fretai.empresa.domain.Empresa;
import br.com.fretai.empresa.domain.EmpresaAnalisada;
import br.com.fretai.empresa.domain.EmpresaRepository;
import br.com.fretai.notificacao.domain.Notificador;
import br.com.fretai.notificacao.domain.TipoNotificacao;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/** A decisão sobre o cadastro não sai na hora: a empresa é avisada quando já pode publicar, ou por que não pode. */
@Component
class AvisosDaEmpresa {

    private static final Logger log = LoggerFactory.getLogger(AvisosDaEmpresa.class);

    private final Notificador notificador;
    private final EmpresaRepository empresaRepository;

    AvisosDaEmpresa(Notificador notificador, EmpresaRepository empresaRepository) {
        this.notificador = notificador;
        this.empresaRepository = empresaRepository;
    }

    @TransactionalEventListener
    public void analisada(EmpresaAnalisada evento) {
        try {
            empresaRepository.findById(evento.empresaId()).map(AvisosDaEmpresa::mensagem).ifPresent(notificador::enviar);
        } catch (RuntimeException e) {
            log.warn("Aviso da análise da empresa {} não enviado: {}", evento.empresaId(), e.getMessage());
        }
    }

    private static Notificador.Mensagem mensagem(Empresa empresa) {
        if (empresa.isAprovada()) {
            return new Notificador.Mensagem(empresa.getTelefone(), TipoNotificacao.EMPRESA_APROVADA,
                    "O cadastro da sua empresa no Fretaí foi aprovado. Você já pode publicar fretes.", List.of());
        }
        return new Notificador.Mensagem(empresa.getTelefone(), TipoNotificacao.EMPRESA_RECUSADA,
                "O cadastro da sua empresa no Fretaí não foi aprovado. Motivo: " + empresa.getMotivoRecusa()
                        + " Você pode pedir outra análise no aplicativo.", List.of(empresa.getMotivoRecusa()));
    }
}

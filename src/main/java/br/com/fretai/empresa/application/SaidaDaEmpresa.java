package br.com.fretai.empresa.application;

import br.com.fretai.usuario.domain.ContaDaEmpresaEncerrada;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/** Empresa sem ninguém que faça login não serve para nada: sai com a conta de quem a representa, na mesma transação. */
@Component
class SaidaDaEmpresa {

    private final EmpresaService empresaService;

    SaidaDaEmpresa(EmpresaService empresaService) {
        this.empresaService = empresaService;
    }

    @EventListener
    void contaEncerrada(ContaDaEmpresaEncerrada evento) {
        empresaService.desativar(evento.empresaId());
    }
}

package br.com.fretai.empresa.domain;

import java.util.UUID;

/** Um administrador aprovou ou recusou o cadastro: a empresa é avisada. */
public record EmpresaAnalisada(UUID empresaId) {
}

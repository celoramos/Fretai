package br.com.fretai.documento.application;

import br.com.fretai.documento.domain.Documento;
import br.com.fretai.documento.domain.DocumentoRepository;
import br.com.fretai.documento.domain.TipoDocumento;
import br.com.fretai.frete.domain.DocumentosDoMotorista;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Para cada tipo que vence, vale o documento verificado de validade mais longa: um vencido com um novo
 * em dia do mesmo tipo não bloqueia.
 */
@Component
class DocumentosDoMotoristaEmDia implements DocumentosDoMotorista {

    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final DocumentoRepository documentoRepository;
    private final Clock relogio = Clock.system(ZoneId.of("America/Sao_Paulo"));

    DocumentosDoMotoristaEmDia(DocumentoRepository documentoRepository) {
        this.documentoRepository = documentoRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> vencidos(UUID motoristaId) {
        LocalDate hoje = LocalDate.now(relogio);
        Map<TipoDocumento, LocalDate> maisLonga = documentoRepository
                .findByMotoristaIdAndVerificadoTrueAndValidoAteIsNotNull(motoristaId).stream()
                .collect(Collectors.toMap(Documento::getTipo, Documento::getValidoAte,
                        (a, b) -> a.isAfter(b) ? a : b));
        return maisLonga.entrySet().stream()
                .filter(e -> e.getValue().isBefore(hoje))
                .sorted(Map.Entry.comparingByKey(Comparator.comparing(Enum::ordinal)))
                .map(e -> e.getKey().getDescricao() + " (venceu em " + e.getValue().format(DATA) + ")")
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Set<String> emDia(UUID motoristaId) {
        LocalDate hoje = LocalDate.now(relogio);
        return documentoRepository.findByMotoristaIdAndVerificadoTrue(motoristaId).stream()
                .filter(d -> !d.vencidoEm(hoje))
                .map(d -> d.getTipo().name())
                .collect(Collectors.toSet());
    }
}

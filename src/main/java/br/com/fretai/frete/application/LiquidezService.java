package br.com.fretai.frete.application;

import br.com.fretai.frete.application.dto.LiquidezResponse;
import br.com.fretai.frete.application.dto.LiquidezResponse.Praca;
import br.com.fretai.frete.application.dto.LiquidezResponse.Travado;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteParaLiquidez;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.StatusFrete;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * As métricas de liquidez do painel do administrador: sem densidade, a busca vira vitrine vazia. Conta em memória
 * os fretes do período (no volume de lançamento, poucos milhares); se crescer, vira agregação no banco.
 */
@Service
public class LiquidezService {

    static final int DIAS_MAXIMO = 90;
    static final int PRACAS = 15;
    static final int TRAVADOS = 50;
    private static final Duration ABERTO_DEMAIS = Duration.ofHours(24);
    private static final Duration ACEITO_SEM_SAIR = Duration.ofHours(48);
    private static final Duration ENTREGUE_SEM_PAGAR = Duration.ofDays(3);
    private static final Set<StatusFrete> ABERTOS = Set.of(StatusFrete.PUBLICADO, StatusFrete.PROPOSTA_ENVIADA);

    private final FreteRepository freteRepository;
    private final Clock relogio = Clock.system(ZoneId.of("America/Sao_Paulo"));

    public LiquidezService(FreteRepository freteRepository) {
        this.freteRepository = freteRepository;
    }

    @Transactional(readOnly = true)
    public LiquidezResponse medir(int dias) {
        if (dias < 1 || dias > DIAS_MAXIMO) {
            throw new IllegalArgumentException("O período vai de 1 a " + DIAS_MAXIMO + " dias.");
        }
        Instant ate = relogio.instant();
        Instant de = ate.minus(Duration.ofDays(dias));
        List<FreteParaLiquidez> fretes = freteRepository.paraLiquidez(de, ate);
        Resumo r = resumir(fretes);
        return new LiquidezResponse(de, ate, r.publicados(), r.aceitos(), r.canceladosSemAceite(), r.taxa(),
                r.mediana(), r.p90(), porPraca(fretes), travados(ate));
    }

    record Resumo(long publicados, long aceitos, long canceladosSemAceite, BigDecimal taxa, Long mediana, Long p90) {
    }

    static Resumo resumir(List<FreteParaLiquidez> fretes) {
        List<Long> minutos = fretes.stream()
                .filter(f -> f.getAceitoEm() != null)
                .map(f -> Duration.between(f.getCriadoEm(), f.getAceitoEm()).toMinutes())
                .sorted()
                .toList();
        long cancelados = fretes.stream()
                .filter(f -> f.getAceitoEm() == null && f.getStatus() == StatusFrete.CANCELADO)
                .count();
        return new Resumo(fretes.size(), minutos.size(), cancelados, taxa(minutos.size(), fretes.size()),
                percentil(minutos, 50), percentil(minutos, 90));
    }

    /** Pelo método do posto mais próximo: um valor que de fato aconteceu, sem interpolar. */
    static Long percentil(List<Long> ordenados, int p) {
        if (ordenados.isEmpty()) {
            return null;
        }
        int posicao = (int) Math.ceil(p / 100.0 * ordenados.size());
        return ordenados.get(Math.max(0, posicao - 1));
    }

    static BigDecimal taxa(long parte, long todo) {
        return todo == 0 ? null : BigDecimal.valueOf(parte).divide(BigDecimal.valueOf(todo), 3, RoundingMode.HALF_UP);
    }

    /** As praças com mais fretes publicados, pela cidade de coleta. */
    static List<Praca> porPraca(List<FreteParaLiquidez> fretes) {
        Map<String, long[]> contas = new LinkedHashMap<>();
        Map<String, String[]> nomes = new LinkedHashMap<>();
        for (FreteParaLiquidez f : fretes) {
            String chave = f.getCidade() + "/" + f.getUf();
            nomes.putIfAbsent(chave, new String[] {f.getCidade(), f.getUf()});
            long[] c = contas.computeIfAbsent(chave, k -> new long[2]);
            c[0]++;
            if (f.getAceitoEm() != null) {
                c[1]++;
            }
        }
        return contas.entrySet().stream()
                .sorted(Comparator.comparingLong((Map.Entry<String, long[]> e) -> e.getValue()[0]).reversed())
                .limit(PRACAS)
                .map(e -> new Praca(nomes.get(e.getKey())[0], nomes.get(e.getKey())[1], e.getValue()[0],
                        e.getValue()[1], taxa(e.getValue()[1], e.getValue()[0])))
                .toList();
    }

    private List<Travado> travados(Instant agora) {
        LocalDate hoje = LocalDate.now(relogio);
        return freteRepository.travados(ABERTOS, agora.minus(ABERTO_DEMAIS), StatusFrete.ACEITO,
                        agora.minus(ACEITO_SEM_SAIR), StatusFrete.EM_TRANSITO, hoje, StatusFrete.ENTREGUE,
                        agora.minus(ENTREGUE_SEM_PAGAR), PageRequest.of(0, TRAVADOS)).stream()
                .map(LiquidezService::travado)
                .toList();
    }

    private static Travado travado(Frete f) {
        String coleta = f.getPontoColeta().getCidade() + "/" + f.getPontoColeta().getUf();
        String entrega = f.getPontoEntrega().getCidade() + "/" + f.getPontoEntrega().getUf();
        return switch (f.getStatus()) {
            case ACEITO -> new Travado(f.getId(), f.getStatus(), "Aceito há mais de 48 h e ainda não saiu.",
                    coleta, entrega, f.getAceitoEm(), f.getPrazoEntrega());
            case EM_TRANSITO -> new Travado(f.getId(), f.getStatus(), "Em trânsito com o prazo de entrega vencido.",
                    coleta, entrega, null, f.getPrazoEntrega());
            case ENTREGUE -> new Travado(f.getId(), f.getStatus(), "Entregue há mais de 3 dias e o saldo não caiu.",
                    coleta, entrega, f.getConcluidoEm(), f.getPrazoEntrega());
            default -> new Travado(f.getId(), f.getStatus(), "Aberto há mais de 24 h sem fechar.",
                    coleta, entrega, f.getCriadoEm(), f.getPrazoEntrega());
        };
    }
}

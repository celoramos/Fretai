package br.com.fretai.pagamento.application;

import br.com.fretai.frete.domain.Frete;
import br.com.fretai.pagamento.application.dto.ComprovanteRendaRequest;
import br.com.fretai.pagamento.application.dto.ComprovanteRendaResponse;
import br.com.fretai.pagamento.application.dto.ComprovanteRendaResponse.Linha;
import br.com.fretai.pagamento.application.dto.ComprovanteRendaResponse.Mes;
import br.com.fretai.pagamento.application.dto.VerificacaoComprovanteResponse;
import br.com.fretai.pagamento.domain.ComprovanteRenda;
import br.com.fretai.pagamento.domain.ComprovanteRendaRepository;
import br.com.fretai.pagamento.domain.Pagamento;
import br.com.fretai.pagamento.domain.PagamentoRepository;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.MotoristaRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Comprovante de renda: o que caiu na chave Pix do motorista mês a mês, para ele levar ao banco, à
 * financeira ou ao seguro. Conta cada parcela no mês em que saiu, como o extrato do app.
 */
@Service
public class ComprovanteRendaService {

    static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
    /** Um ano é o que bancos e financeiras costumam pedir; mais que isso vira relatório, não comprovante. */
    private static final int MESES_NO_MAXIMO = 12;

    private final PagamentoRepository pagamentoRepository;
    private final ComprovanteRendaRepository comprovanteRepository;
    private final MotoristaRepository motoristaRepository;
    private final Clock relogio = Clock.system(FUSO);

    public ComprovanteRendaService(PagamentoRepository pagamentoRepository,
                                   ComprovanteRendaRepository comprovanteRepository,
                                   MotoristaRepository motoristaRepository) {
        this.pagamentoRepository = pagamentoRepository;
        this.comprovanteRepository = comprovanteRepository;
        this.motoristaRepository = motoristaRepository;
    }

    @Transactional
    public ComprovanteRendaResponse emitir(UUID motoristaId, ComprovanteRendaRequest request) {
        YearMonth de = request.de();
        YearMonth ate = request.ate();
        if (de.isAfter(ate)) {
            throw new IllegalArgumentException("O mês de início vem antes do mês final.");
        }
        if (ate.isAfter(YearMonth.now(relogio))) {
            throw new IllegalArgumentException("O comprovante vai até o mês atual: renda futura não se comprova.");
        }
        long meses = ChronoUnit.MONTHS.between(de, ate) + 1;
        if (meses > MESES_NO_MAXIMO) {
            throw new IllegalArgumentException("O comprovante cobre até " + MESES_NO_MAXIMO + " meses.");
        }
        Motorista motorista = motoristaRepository.findById(motoristaId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Motorista não encontrado."));

        Instant inicio = de.atDay(1).atStartOfDay(FUSO).toInstant();
        Instant fim = ate.plusMonths(1).atDay(1).atStartOfDay(FUSO).toInstant();
        List<Linha> linhas = linhas(pagamentoRepository.recebidosNoPeriodo(motoristaId, inicio, fim), inicio, fim);
        BigDecimal total = somar(linhas);
        int fretes = (int) linhas.stream().map(Linha::freteId).distinct().count();

        ComprovanteRenda comprovante = comprovanteRepository.save(new ComprovanteRenda(motorista, de.atDay(1),
                ate.atEndOfMonth(), total, fretes, Instant.now(relogio)));
        List<Mes> porMes = new ArrayList<>();
        for (YearMonth mes = de; !mes.isAfter(ate); mes = mes.plusMonths(1)) {
            YearMonth deste = mes;
            List<Linha> doMes = linhas.stream().filter(l -> YearMonth.from(l.data()).equals(deste)).toList();
            porMes.add(new Mes(mes, somar(doMes), (int) doMes.stream().map(Linha::freteId).distinct().count()));
        }
        return new ComprovanteRendaResponse(comprovante.getCodigoImpresso(), motorista.getNome(),
                formatarCpf(motorista.getCpf()), comprovante.getPeriodoInicio(), comprovante.getPeriodoFim(), total,
                total.divide(BigDecimal.valueOf(meses), 2, RoundingMode.HALF_UP), fretes, porMes, linhas,
                comprovante.getEmitidoEm());
    }

    /** Público: quem recebeu o papel confere se o Fretaí emitiu mesmo esse comprovante. */
    @Transactional(readOnly = true)
    public VerificacaoComprovanteResponse verificar(String codigo) {
        ComprovanteRenda c = comprovanteRepository.findByCodigo(ComprovanteRenda.normalizarCodigo(codigo))
                .orElseThrow(() -> new RecursoNaoEncontradoException(
                        "Nenhum comprovante com este código. Confira as 12 letras e números do papel."));
        return new VerificacaoComprovanteResponse(c.getCodigoImpresso(), c.getMotorista().getNome(),
                mascararCpf(c.getMotorista().getCpf()), c.getPeriodoInicio(), c.getPeriodoFim(), c.getTotal(),
                c.getFretes(), c.getEmitidoEm());
    }

    /** As parcelas que saíram dentro do período: um frete pode ter o adiantamento num mês e o saldo no outro. */
    private static List<Linha> linhas(List<Pagamento> pagamentos, Instant inicio, Instant fim) {
        List<Linha> linhas = new ArrayList<>();
        Set<UUID> vistos = new HashSet<>();
        for (Pagamento p : pagamentos) {
            if (!vistos.add(p.getId())) {
                continue;
            }
            Frete frete = p.getFrete();
            String rota = frete.getPontoColeta().getCidade() + " → " + frete.getPontoEntrega().getCidade();
            if (p.getValorAdiantamento().signum() > 0 && dentro(p.getAdiantamentoLiberadoEm(), inicio, fim)) {
                linhas.add(new Linha(dia(p.getAdiantamentoLiberadoEm()), frete.getId(), rota, "Adiantamento",
                        p.getValorAdiantamento()));
            }
            if (dentro(p.getSaldoLiberadoEm(), inicio, fim)) {
                linhas.add(new Linha(dia(p.getSaldoLiberadoEm()), frete.getId(), rota, "Saldo", p.getValorSaldo()));
            }
        }
        linhas.sort(Comparator.comparing(Linha::data));
        return linhas;
    }

    private static boolean dentro(Instant quando, Instant inicio, Instant fim) {
        return quando != null && !quando.isBefore(inicio) && quando.isBefore(fim);
    }

    private static LocalDate dia(Instant quando) {
        return LocalDate.ofInstant(quando, FUSO);
    }

    private static BigDecimal somar(List<Linha> linhas) {
        return linhas.stream().map(Linha::valor).reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
    }

    static String formatarCpf(String cpf) {
        return cpf.substring(0, 3) + "." + cpf.substring(3, 6) + "." + cpf.substring(6, 9) + "-" + cpf.substring(9);
    }

    /** O padrão da LGPD na prática: os três primeiros e os dois últimos dígitos escondidos. */
    static String mascararCpf(String cpf) {
        return "***." + cpf.substring(3, 6) + "." + cpf.substring(6, 9) + "-**";
    }
}

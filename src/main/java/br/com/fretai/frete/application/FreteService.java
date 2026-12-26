package br.com.fretai.frete.application;

import br.com.fretai.empresa.domain.Empresa;
import br.com.fretai.frete.application.dto.ContatoResponse;
import br.com.fretai.frete.application.dto.EventoFreteResponse;
import br.com.fretai.frete.application.dto.FreteResponse;
import br.com.fretai.frete.application.dto.SolicitarFreteRequest;
import br.com.fretai.frete.domain.Autor;
import br.com.fretai.frete.domain.EnderecoFrete;
import br.com.fretai.frete.domain.EstadiasEmAberto;
import br.com.fretai.frete.domain.EventosFrete;
import br.com.fretai.frete.domain.FiltroBusca;
import br.com.fretai.frete.domain.Frete;
import br.com.fretai.frete.domain.FreteRepository;
import br.com.fretai.frete.domain.GarantiaDoFrete;
import br.com.fretai.frete.domain.IdentidadeDoMotorista;
import br.com.fretai.frete.domain.Proposta;
import br.com.fretai.frete.domain.PropostaRepository;
import br.com.fretai.frete.domain.StatusFrete;
import br.com.fretai.frete.domain.StatusProposta;
import br.com.fretai.shared.exception.AcessoNegadoException;
import br.com.fretai.shared.exception.IdentidadeNecessariaException;
import br.com.fretai.shared.exception.RecursoNaoEncontradoException;
import br.com.fretai.shared.exception.RegraNegocioException;
import br.com.fretai.shared.seguranca.UsuarioLogado;
import br.com.fretai.usuario.application.EmailConfirmado;
import br.com.fretai.usuario.domain.Cliente;
import br.com.fretai.usuario.domain.ClienteRepository;
import br.com.fretai.usuario.domain.Motorista;
import br.com.fretai.usuario.domain.MotoristaRepository;
import br.com.fretai.veiculo.domain.Veiculo;
import br.com.fretai.veiculo.domain.VeiculoRepository;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Orquestra os casos de uso de frete: carrega o que precisa, delega a regra
 * para a entidade {@link Frete} e devolve um DTO. As regras de transição de
 * status moram na entidade, não aqui.
 */
@Service
public class FreteService {

    private final FreteRepository freteRepository;
    private final ClienteRepository clienteRepository;
    private final MotoristaRepository motoristaRepository;
    private final VeiculoRepository veiculoRepository;
    private final PropostaRepository propostaRepository;
    private final PreparacaoFrete preparacao;
    private final GarantiaDoFrete garantia;
    private final EmailConfirmado email;
    private final EstadiasEmAberto estadias;
    private final IdentidadeDoMotorista identidade;
    private final DocumentosEmDia documentos;
    private final HabilitacaoAntt habilitacao;
    private final ApplicationEventPublisher eventos;

    public FreteService(FreteRepository freteRepository, ClienteRepository clienteRepository,
                        MotoristaRepository motoristaRepository, VeiculoRepository veiculoRepository,
                        PropostaRepository propostaRepository, PreparacaoFrete preparacao,
                        GarantiaDoFrete garantia, EmailConfirmado email, EstadiasEmAberto estadias,
                        IdentidadeDoMotorista identidade, DocumentosEmDia documentos, HabilitacaoAntt habilitacao,
                        ApplicationEventPublisher eventos) {
        this.freteRepository = freteRepository;
        this.clienteRepository = clienteRepository;
        this.motoristaRepository = motoristaRepository;
        this.veiculoRepository = veiculoRepository;
        this.propostaRepository = propostaRepository;
        this.preparacao = preparacao;
        this.garantia = garantia;
        this.email = email;
        this.estadias = estadias;
        this.identidade = identidade;
        this.documentos = documentos;
        this.habilitacao = habilitacao;
        this.eventos = eventos;
    }

    @Transactional
    public FreteResponse solicitar(SolicitarFreteRequest request) {
        Cliente cliente = clienteRepository.findById(request.clienteId())
                .orElseThrow(() -> new RecursoNaoEncontradoException("Cliente não encontrado."));
        email.exigir(cliente.getId());
        exigirSemDivida(estadias, cliente.getId());

        EnderecoFrete coleta = preparacao.montarEndereco(request.coleta());
        EnderecoFrete entrega = preparacao.montarEndereco(request.entrega());

        Frete frete = new Frete(cliente, coleta, entrega,
                request.nomeDestinatario(), request.telefoneDestinatario(),
                request.descricaoCarga(), request.pesoKg(), request.valor(), request.dataColeta(),
                request.categoriaVeiculo(), request.tipoCarga());
        frete.definirExigenciaDeRosto(request.exigirRostoNaSaida());
        preparacao.completar(frete, request.dataColeta());
        Frete salvo = freteRepository.save(frete);
        eventos.publishEvent(new EventosFrete.FretePublicado(salvo.getId()));
        return FreteResponse.de(salvo);
    }

    /** Quem não pode ver recebe o mesmo 404 de um frete que não existe: a resposta não confirma que ele existe. */
    @Transactional(readOnly = true)
    public FreteResponse buscar(UUID freteId, UsuarioLogado quem) {
        Frete frete = carregar(freteId);
        if (!podeVer(frete, quem)) {
            throw new RecursoNaoEncontradoException("Frete não encontrado.");
        }
        return FreteResponse.de(frete, quem);
    }

    /**
     * Quem participa (ou administra) vê o frete em qualquer situação; o motorista que mandou proposta vê que
     * ele fechou ou foi cancelado; os demais, só a vitrine. Antes, qualquer conta logada abria qualquer frete,
     * com placa, motorista, carga, valor e rota: o mapa de quem está na estrada.
     */
    private boolean podeVer(Frete frete, UsuarioLogado quem) {
        return quem.isAdmin() || frete.ehContratante(quem) || frete.ehMotoristaDoFrete(quem)
                || FiltroBusca.STATUS_VISIVEIS.contains(frete.getStatus())
                || propostaRepository.existsByFreteIdAndMotoristaId(frete.getId(), quem.id());
    }

    /** Os fretes que um cliente pediu; quem pode ver a lista o controller já conferiu. */
    @Transactional(readOnly = true)
    public Page<FreteResponse> listarDoCliente(UUID clienteId, Pageable pageable) {
        return freteRepository.findByClienteId(clienteId, pageable).map(FreteResponse::de);
    }

    /** A vitrine é de todos; fretes fechados, em viagem ou cancelados, só o administrador lista por situação. */
    @Transactional(readOnly = true)
    public Page<FreteResponse> listarPorStatus(StatusFrete status, Pageable pageable, UsuarioLogado quem) {
        exigir(quem.isAdmin() || FiltroBusca.STATUS_VISIVEIS.contains(status),
                "Fora da vitrine, só quem participa vê o frete. Seus fretes estão em Meus fretes.");
        return freteRepository.findByStatus(status, pageable).map(f -> FreteResponse.de(f, quem));
    }

    /** Trilha de auditoria: só quem participa do frete (ou um administrador) vê. */
    @Transactional(readOnly = true)
    public List<EventoFreteResponse> historico(UUID freteId, UsuarioLogado quem) {
        Frete frete = carregar(freteId);
        exigir(quem.isAdmin() || frete.ehContratante(quem) || frete.ehMotoristaDoFrete(quem),
                "Só quem participa do frete vê o histórico.");
        return frete.getEventos().stream().map(EventoFreteResponse::de).toList();
    }

    /**
     * O outro lado do frete, para o WhatsApp: o motorista recebe quem contratou (o cliente ou a empresa) e
     * quem contratou recebe o motorista. Só depois de fechar e enquanto o frete anda; antes do aceite o
     * telefone não sai, para ninguém fechar por fora.
     */
    @Transactional(readOnly = true)
    public ContatoResponse contato(UUID freteId, UsuarioLogado quem) {
        Frete frete = carregar(freteId);
        boolean ehMotorista = frete.ehMotoristaDoFrete(quem);
        exigir(ehMotorista || frete.ehContratante(quem), "Só quem participa do frete vê o contato.");
        switch (frete.getStatus()) {
            case PUBLICADO, PROPOSTA_ENVIADA -> throw new RegraNegocioException("O contato aparece depois que o frete fecha.");
            case PAGO, CANCELADO -> throw new RegraNegocioException("Este frete já terminou.");
            default -> {
            }
        }
        if (!ehMotorista) {
            Motorista motorista = frete.getMotorista();
            return new ContatoResponse(motorista.getNome(), motorista.getTelefone());
        }
        Empresa empresa = frete.getEmpresa();
        if (empresa != null) {
            String nome = empresa.getNomeFantasia() != null ? empresa.getNomeFantasia() : empresa.getRazaoSocial();
            return new ContatoResponse(nome, empresa.getTelefone());
        }
        return new ContatoResponse(frete.getCliente().getNome(), frete.getCliente().getTelefone());
    }

    /** Aceite pelo valor anunciado: vira uma proposta do motorista, já aceita. */
    @Transactional
    public FreteResponse aceitar(UUID freteId, UUID motoristaId, UUID veiculoId) {
        Motorista motorista = motoristaRepository.findById(motoristaId)
                .filter(Motorista::isAtivo)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Motorista não encontrado."));
        email.exigir(motoristaId);
        if (!identidade.podeNegociar(motoristaId)) {
            throw new IdentidadeNecessariaException(IdentidadeNecessariaException.PARA_O_MOTORISTA);
        }
        documentos.exigir(motoristaId, true);
        Veiculo veiculo = veiculoId == null ? null : veiculoRepository.findById(veiculoId)
                .filter(v -> v.pertenceA(motoristaId))
                .orElseThrow(() -> new RecursoNaoEncontradoException("Veículo não encontrado."));
        Autor autor = new Autor(motoristaId, motorista.getPapel());
        FreteResponse aceito = transicionar(freteId, frete -> {
            habilitacao.exigir(frete, motorista, true);
            propostaRepository.save(frete.aceitarPeloValorAnunciado(motorista, veiculo, autor));
            encerrarPropostas(freteId);
            preparacao.reavaliarPreco(frete);
        });
        eventos.publishEvent(new EventosFrete.FreteAceito(freteId, autor.papel()));
        return aceito;
    }

    @Transactional
    public FreteResponse iniciarTransporte(UUID freteId, UsuarioLogado quem) {
        return transicionar(freteId, frete -> {
            exigir(quem.isAdmin() || frete.ehMotoristaDoFrete(quem), "Só o motorista do frete inicia o transporte.");
            exigirPixGarantido(frete);
            String observacao = null;
            // Fora de ACEITO quem responde é a máquina de estados, logo abaixo.
            if (frete.isExigirRostoNaSaida() && !quem.isAdmin() && frete.getStatus() == StatusFrete.ACEITO) {
                if (!identidade.saidaConferida(freteId, quem.id())) {
                    throw new RegraNegocioException("Este frete pede a conferência do rosto na saída. "
                            + "Tire a selfie antes de iniciar.");
                }
                observacao = "Rosto conferido na saída.";
            }
            frete.iniciarTransporte(Autor.de(quem), observacao);
            eventos.publishEvent(new EventosFrete.TransporteIniciado(freteId));
        });
    }

    /**
     * A selfie da saída não bateu (ou o serviço caiu) e o contratante, que está vendo o motorista, libera na mão.
     * A viagem começa em nome dele, e o adiantamento sai pelo mesmo evento de sempre.
     */
    @Transactional
    public FreteResponse liberarSaida(UUID freteId, UsuarioLogado quem) {
        return transicionar(freteId, frete -> {
            exigir(frete.ehContratante(quem), "Só quem contratou o frete libera a saída.");
            if (!frete.isExigirRostoNaSaida()) {
                throw new RegraNegocioException("Este frete não pede a conferência do rosto na saída.");
            }
            // Fora de ACEITO quem responde é a máquina de estados, logo abaixo.
            if (frete.getStatus() == StatusFrete.ACEITO && !identidade.saidaNaoConferida(freteId)) {
                throw new RegraNegocioException("Só dá para liberar a saída depois de uma conferência do rosto que falhou.");
            }
            exigirPixGarantido(frete);
            frete.iniciarTransporte(Autor.de(quem), "Saída liberada pelo contratante, sem conferência facial.");
            eventos.publishEvent(new EventosFrete.TransporteIniciado(freteId));
        });
    }

    /** Vale para todos, inclusive o administrador. Fora de ACEITO quem responde é a máquina de estados. */
    private void exigirPixGarantido(Frete frete) {
        if (frete.getStatus() == StatusFrete.ACEITO && !garantia.pixGarantido(frete.getId())) {
            throw new RegraNegocioException("O Pix deste frete ainda não foi confirmado. "
                    + "A carga só sai com o pagamento garantido.");
        }
    }

    @Transactional
    public FreteResponse concluirEntrega(UUID freteId, UsuarioLogado quem) {
        return transicionar(freteId, frete -> {
            exigir(quem.isAdmin() || frete.ehMotoristaDoFrete(quem), "Só o motorista do frete conclui a entrega.");
            // Fora de EM_TRANSITO quem responde é a máquina de estados, logo abaixo.
            if (frete.getStatus() == StatusFrete.EM_TRANSITO && garantia.dependeDoCanhoto(freteId)) {
                throw new RegraNegocioException("Este frete tem pagamento com garantia: confirme a entrega pelo "
                        + "canhoto digital, que libera o saldo.");
            }
            frete.concluir(Autor.de(quem));
            eventos.publishEvent(new EventosFrete.FreteEntregue(freteId));
        });
    }

    @Transactional
    public FreteResponse cancelar(UUID freteId, String motivo, UsuarioLogado quem) {
        return transicionar(freteId, frete -> {
            exigir(quem.isAdmin() || frete.ehContratante(quem) || frete.ehMotoristaDoFrete(quem),
                    "Só quem contratou ou o motorista do frete pode cancelar.");
            frete.cancelar(motivo, Autor.de(quem));
            List<UUID> comPropostaAberta = encerrarPropostas(freteId);
            eventos.publishEvent(new EventosFrete.FreteCancelado(freteId, quem.papel(), comPropostaAberta));
        });
    }

    /**
     * Fechado ou cancelado, o frete não deixa proposta esperando resposta que não vem.
     *
     * @return os motoristas que tinham proposta em aberto
     */
    private List<UUID> encerrarPropostas(UUID freteId) {
        List<Proposta> abertas = propostaRepository.findByFreteIdAndStatus(freteId, StatusProposta.ENVIADA);
        abertas.forEach(Proposta::encerrar);
        return abertas.stream().map(p -> p.getMotorista().getId()).distinct().toList();
    }

    private FreteResponse transicionar(UUID freteId, Consumer<Frete> transicao) {
        Frete frete = carregar(freteId);
        transicao.accept(frete);
        // saveAndFlush força o UPDATE agora: se outro request alterou o frete
        // no meio do caminho, o @Version estoura aqui e vira 409.
        return FreteResponse.de(freteRepository.saveAndFlush(frete));
    }

    /** Quem deixou um motorista esperando paga a estadia antes de chamar outro. */
    static void exigirSemDivida(EstadiasEmAberto estadias, UUID contratanteId) {
        estadias.primeira(contratanteId).ifPresent(devido -> {
            throw new EstadiaEmAbertoException(devido);
        });
    }

    static void exigir(boolean permitido, String mensagem) {
        if (!permitido) {
            throw new AcessoNegadoException(mensagem);
        }
    }

    private Frete carregar(UUID freteId) {
        return freteRepository.findById(freteId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Frete não encontrado."));
    }
}

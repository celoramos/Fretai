package br.com.fretai.support;

import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Servidor HTTP local para testar os clients das APIs externas sem internet.
 * Usa o HttpServer que já vem no JDK, então não precisa de WireMock nem de
 * outra dependência. Cada teste define a resposta e depois confere o que chegou.
 */
public final class ServidorHttpFalso implements AutoCloseable {

    private final HttpServer servidor;
    private final List<URI> requisicoes = new ArrayList<>();
    private final List<String> userAgents = new ArrayList<>();
    private final List<Headers> cabecalhos = new ArrayList<>();
    private final List<String> corpos = new ArrayList<>();
    private final List<String> chamadas = new ArrayList<>();
    private volatile int status = 200;
    private volatile String corpo = "{}";
    private final Deque<String> sequencia = new ConcurrentLinkedDeque<>();

    public ServidorHttpFalso() {
        try {
            servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        servidor.createContext("/", troca -> {
            String recebido = new String(troca.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            synchronized (requisicoes) {
                chamadas.add(troca.getRequestMethod() + " " + troca.getRequestURI().getPath());
                requisicoes.add(troca.getRequestURI());
                userAgents.add(troca.getRequestHeaders().getFirst("User-Agent"));
                cabecalhos.add(troca.getRequestHeaders());
                corpos.add(recebido);
            }
            String daVez = sequencia.poll();
            byte[] bytes = (daVez != null ? daVez : corpo).getBytes(StandardCharsets.UTF_8);
            troca.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
            troca.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
            if (bytes.length > 0) {
                troca.getResponseBody().write(bytes);
            }
            troca.close();
        });
        servidor.start();
    }

    public String url() {
        return "http://127.0.0.1:" + servidor.getAddress().getPort();
    }

    public ServidorHttpFalso responder(int status, String corpo) {
        this.status = status;
        this.corpo = corpo;
        return this;
    }

    /** Uma resposta 200 por requisição, na ordem (páginas de uma lista). Acabando, volta a do {@link #responder}. */
    public ServidorHttpFalso responderEmSequencia(String... corpos) {
        sequencia.addAll(List.of(corpos));
        return this;
    }

    public List<URI> requisicoes() {
        synchronized (requisicoes) {
            return List.copyOf(requisicoes);
        }
    }

    /** Método e caminho de cada requisição, na ordem: "DELETE /payments/pay_1". */
    public List<String> chamadas() {
        synchronized (requisicoes) {
            return List.copyOf(chamadas);
        }
    }

    public String ultimoUserAgent() {
        synchronized (requisicoes) {
            return userAgents.getLast();
        }
    }

    /** Um cabeçalho da última requisição (ex.: o token de um serviço interno). */
    public String ultimoCabecalho(String nome) {
        synchronized (requisicoes) {
            return cabecalhos.getLast().getFirst(nome);
        }
    }

    /** O corpo da última requisição, para conferir o que um client de POST mandou. */
    public String ultimoCorpo() {
        synchronized (requisicoes) {
            return corpos.getLast();
        }
    }

    @Override
    public void close() {
        servidor.stop(0);
    }
}

package br.com.fretai.shared.api;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.HexFormat;

/**
 * De onde veio a requisição, para contar tentativas. Em IPv6 vale a rede /64: é o que cada assinante recebe,
 * e contar por endereço daria a ele um contador novo a cada pedido.
 *
 * <p>Atrás de proxy o endereço só é o do cliente com {@code server.forward-headers-strategy} ligado (é o padrão
 * do {@code application.yml}); sem isso, todos os usuários dividiriam o contador do proxy.
 */
public final class OrigemDaRequisicao {

    private static final int BYTES_DA_REDE = 8;

    private OrigemDaRequisicao() {
    }

    public static String de(HttpServletRequest http) {
        return normalizar(http.getRemoteAddr());
    }

    static String normalizar(String ip) {
        if (ip == null || !ip.contains(":")) {
            return String.valueOf(ip);
        }
        try {
            // Com ":" o texto é sempre um endereço literal: não há consulta de DNS.
            InetAddress endereco = InetAddress.getByName(ip);
            return endereco instanceof Inet6Address
                    ? HexFormat.of().formatHex(Arrays.copyOf(endereco.getAddress(), BYTES_DA_REDE)) + "/64"
                    : endereco.getHostAddress();
        } catch (UnknownHostException e) {
            return ip;
        }
    }
}

package br.com.fretai.shared.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("Origem da requisição")
class OrigemDaRequisicaoTest {

    @Test
    @DisplayName("IPv4 conta por endereço")
    void ipv4() {
        assertEquals("203.0.113.7", OrigemDaRequisicao.normalizar("203.0.113.7"));
    }

    @Test
    @DisplayName("IPv6 conta pela rede /64, que é de um assinante só")
    void ipv6() {
        String umEndereco = OrigemDaRequisicao.normalizar("2001:db8:1:2::1");

        assertEquals(umEndereco, OrigemDaRequisicao.normalizar("2001:db8:1:2:aaaa:bbbb:cccc:dddd"));
        assertNotEquals(umEndereco, OrigemDaRequisicao.normalizar("2001:db8:1:3::1"));
    }

    @Test
    @DisplayName("IPv4 escrito como IPv6 é o mesmo IPv4")
    void ipv4MapeadoEmIpv6() {
        assertEquals("203.0.113.7", OrigemDaRequisicao.normalizar("::ffff:203.0.113.7"));
    }

    @Test
    @DisplayName("Endereço inválido ou ausente não derruba a requisição")
    void invalido() {
        assertEquals("::zz", OrigemDaRequisicao.normalizar("::zz"));
        assertEquals("null", OrigemDaRequisicao.normalizar(null));
    }
}

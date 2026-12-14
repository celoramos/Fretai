package br.com.fretai.identidade.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("Verificação de identidade (cadastro facial)")
class VerificacaoIdentidadeTest {

    private static final UUID MOTORISTA = UUID.randomUUID();
    private static final UUID ADMIN = UUID.randomUUID();

    private static VerificacaoIdentidade emRevisao() {
        return VerificacaoIdentidade.emRevisao(MOTORISTA, 0.21, 0.95, "fake", "identidade/x-cnh.jpg",
                "identidade/x-selfie.jpg", "cifrado");
    }

    @Test
    @DisplayName("Aprovada direto não guarda selfie")
    void aprovadaNaoGuardaSelfie() {
        VerificacaoIdentidade v = VerificacaoIdentidade.aprovada(MOTORISTA, 0.81, 0.97, "fake",
                "identidade/x-cnh.jpg", "cifrado");

        assertEquals(StatusIdentidade.APROVADA, v.getStatus());
        assertNull(v.getChaveSelfie());
        assertEquals("cifrado", v.getEmbeddingCifrado());
        assertNotNull(v.getCriadoEm());
    }

    @Test
    @DisplayName("O admin aprova a revisão: a selfie sai, o rosto fica")
    void aprovarDevolveSelfieEGuardaRosto() {
        VerificacaoIdentidade v = emRevisao();

        String selfie = v.aprovar(ADMIN);

        assertEquals("identidade/x-selfie.jpg", selfie);
        assertEquals(StatusIdentidade.APROVADA, v.getStatus());
        assertNull(v.getChaveSelfie());
        assertEquals("cifrado", v.getEmbeddingCifrado());
        assertEquals(ADMIN, v.getDecididoPor());
        assertNotNull(v.getDecididoEm());
    }

    @Test
    @DisplayName("Só se aprova o que está em revisão")
    void aprovarSoEmRevisao() {
        VerificacaoIdentidade v = VerificacaoIdentidade.aprovada(MOTORISTA, 0.81, 0.97, "fake", "c", "cifrado");

        assertThrows(IllegalStateException.class, () -> v.aprovar(ADMIN));
    }

    @Test
    @DisplayName("Recusar apaga o rosto e devolve a selfie para apagar")
    void recusarZeraEmbeddingEDevolveSelfie() {
        VerificacaoIdentidade v = emRevisao();

        String selfie = v.recusar(ADMIN, "Foto da CNH de outra pessoa");

        assertEquals("identidade/x-selfie.jpg", selfie);
        assertEquals(StatusIdentidade.RECUSADA, v.getStatus());
        assertEquals("Foto da CNH de outra pessoa", v.getMotivoRecusa());
        assertNull(v.getChaveSelfie());
        assertNull(v.getEmbeddingCifrado());
    }

    @Test
    void recusarSoEmRevisao() {
        VerificacaoIdentidade v = emRevisao();
        v.recusar(ADMIN, "motivo");

        assertThrows(IllegalStateException.class, () -> v.recusar(ADMIN, "de novo"));
    }

    @Test
    @DisplayName("Apagar a biometria tira selfie e rosto, e devolve o que apagar do armazenamento")
    void apagarBiometriaDevolveChaves() {
        VerificacaoIdentidade v = emRevisao();

        List<String> apagar = v.apagarBiometria();

        assertEquals(List.of("identidade/x-selfie.jpg"), apagar);
        assertNull(v.getChaveSelfie());
        assertNull(v.getEmbeddingCifrado());
        assertTrue(v.apagarBiometria().isEmpty());
    }
}

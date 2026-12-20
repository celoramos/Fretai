package br.com.fretai.arquivo.domain;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("Foto sem metadados")
class SemMetadadosTest {

    private static final String GPS = "GPS -12.9935 -38.4562";

    @Test
    @DisplayName("JPEG perde GPS, XMP e comentário, e os pixels continuam os mesmos")
    void jpeg() throws IOException {
        byte[] original = imagem("jpg");
        byte[] comDados = depoisDoInicio(original, juntar(
                bloco(0xE1, juntar("Exif\0\0".getBytes(StandardCharsets.US_ASCII), tiff(1))),
                bloco(0xE1, ("http://ns.adobe.com/xap/1.0/\0" + GPS).getBytes(StandardCharsets.US_ASCII)),
                bloco(0xFE, GPS.getBytes(StandardCharsets.US_ASCII))));
        assertTrue(contem(comDados, GPS));

        byte[] limpo = SemMetadados.limpar(comDados);

        assertFalse(contem(limpo, GPS));
        assertFalse(contem(limpo, "Exif"));
        assertMesmaImagem(original, limpo);
    }

    @Test
    @DisplayName("A orientação do EXIF fica (senão a foto sai deitada), sem o resto")
    void orientacao() throws IOException {
        byte[] comDados = depoisDoInicio(imagem("jpg"),
                bloco(0xE1, juntar("Exif\0\0".getBytes(StandardCharsets.US_ASCII), tiff(6))));

        byte[] limpo = SemMetadados.limpar(comDados);

        assertFalse(contem(limpo, GPS));
        assertTrue(contem(limpo, "Exif"));
        // Cabeçalho do bloco (4), "Exif\0\0" (6), cabeçalho TIFF (8), contagem (2), tag, tipo e quantidade (8).
        assertEquals(6, ByteBuffer.wrap(limpo).getShort(2 + 4 + 6 + 8 + 2 + 8));
        assertNotNull(ImageIO.read(new ByteArrayInputStream(limpo)));
    }

    @Test
    @DisplayName("O que vem colado depois do fim do JPEG não é guardado")
    void depoisDoFim() throws IOException {
        byte[] original = imagem("jpg");
        byte[] limpo = SemMetadados.limpar(juntar(original, GPS.getBytes(StandardCharsets.US_ASCII)));

        assertFalse(contem(limpo, GPS));
        assertMesmaImagem(original, limpo);
    }

    @Test
    @DisplayName("PNG perde os textos e o EXIF")
    void png() throws IOException {
        byte[] original = imagem("png");
        // Depois do cabeçalho (8) e do IHDR (25).
        byte[] comDados = inserir(original, 33, juntar(
                blocoPng("tEXt", "Comment\0" + GPS), blocoPng("eXIf", GPS), blocoPng("iTXt", GPS)));

        byte[] limpo = SemMetadados.limpar(comDados);

        assertArrayEquals(original, limpo);
    }

    @Test
    @DisplayName("Arquivo cortado, com tamanho mentiroso ou de outro tipo volta como veio")
    void quebrados() {
        byte[][] casos = {
                {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2},
                {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE1, (byte) 0xFF, (byte) 0xFF, 0},
                {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE1, 0, 0, 0, 0},
                {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF},
                {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 9, 9},
                {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x7F, (byte) 0xFF, (byte) 0xFF, (byte) 0xFF,
                        'I', 'D', 'A', 'T', 0, 0, 0, 0},
                "%PDF-1.4 texto".getBytes(StandardCharsets.US_ASCII),
                {}
        };
        for (byte[] caso : casos) {
            assertArrayEquals(caso, SemMetadados.limpar(caso));
        }
    }

    // ---------- auxiliares ----------

    private static byte[] imagem(String formato) throws IOException {
        BufferedImage imagem = new BufferedImage(40, 24, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < 40; x++) {
            for (int y = 0; y < 24; y++) {
                imagem.setRGB(x, y, (x * 6) << 16 | (y * 10) << 8 | (x * y) % 256);
            }
        }
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(imagem, formato, saida));
        return saida.toByteArray();
    }

    /** TIFF little-endian com a orientação e um texto com o GPS no fim. */
    private static byte[] tiff(int orientacao) {
        byte[] gps = GPS.getBytes(StandardCharsets.US_ASCII);
        return ByteBuffer.allocate(26 + gps.length).order(ByteOrder.LITTLE_ENDIAN)
                .putShort((short) 0x4949).putShort((short) 42).putInt(8)
                .putShort((short) 1)
                .putShort((short) 0x0112).putShort((short) 3).putInt(1).putShort((short) orientacao).putShort((short) 0)
                .putInt(0).put(gps).array();
    }

    private static byte[] bloco(int marca, byte[] dados) {
        return ByteBuffer.allocate(4 + dados.length).put((byte) 0xFF).put((byte) marca)
                .putShort((short) (dados.length + 2)).put(dados).array();
    }

    private static byte[] blocoPng(String tipo, String texto) {
        byte[] corpo = (tipo + texto).getBytes(StandardCharsets.US_ASCII);
        CRC32 crc = new CRC32();
        crc.update(corpo);
        return ByteBuffer.allocate(corpo.length + 8).putInt(corpo.length - 4).put(corpo)
                .putInt((int) crc.getValue()).array();
    }

    private static byte[] depoisDoInicio(byte[] jpeg, byte[] blocos) {
        return inserir(jpeg, 2, blocos);
    }

    private static byte[] inserir(byte[] arquivo, int posicao, byte[] novo) {
        return ByteBuffer.allocate(arquivo.length + novo.length).put(arquivo, 0, posicao).put(novo)
                .put(arquivo, posicao, arquivo.length - posicao).array();
    }

    private static byte[] juntar(byte[]... partes) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        for (byte[] parte : partes) {
            saida.writeBytes(parte);
        }
        return saida.toByteArray();
    }

    private static boolean contem(byte[] arquivo, String texto) {
        return new String(arquivo, StandardCharsets.ISO_8859_1).contains(texto);
    }

    private static void assertMesmaImagem(byte[] a, byte[] b) throws IOException {
        BufferedImage primeira = ImageIO.read(new ByteArrayInputStream(a));
        BufferedImage segunda = ImageIO.read(new ByteArrayInputStream(b));
        int largura = primeira.getWidth();
        int altura = primeira.getHeight();
        assertArrayEquals(primeira.getRGB(0, 0, largura, altura, null, 0, largura),
                segunda.getRGB(0, 0, largura, altura, null, 0, largura));
    }
}

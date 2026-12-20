package br.com.fretai.arquivo.domain;

import java.io.ByteArrayOutputStream;
import java.nio.BufferUnderflowException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.Set;

/**
 * Tira da foto o que não é imagem. O celular grava no JPEG o GPS de onde ela foi tirada, a hora e o aparelho: a
 * foto da carga, feita na casa do cliente, entregaria o endereço que a API esconde de quem não participa.
 *
 * <p>Trabalha nos blocos do arquivo, sem decodificar: a imagem sai idêntica, sem perda, e uma foto montada para
 * ocupar gigabytes ao abrir não abre aqui. Do EXIF fica só a orientação, senão a foto sairia deitada. Arquivo
 * que não segue o formato volta como veio. PDF não é mexido.
 */
public final class SemMetadados {

    private static final int APP0 = 0xE0;
    private static final int APP1 = 0xE1;
    private static final int APP2 = 0xE2;
    private static final int APP14 = 0xEE;
    private static final int APP15 = 0xEF;
    private static final int COMENTARIO = 0xFE;
    private static final int INICIO_DOS_DADOS = 0xDA;
    private static final int FIM = 0xD9;

    private static final int PNG_CABECALHO = 8;
    /** Tamanho (4), tipo (4) e CRC (4) em volta dos dados de cada bloco. */
    private static final int PNG_MOLDURA = 12;
    private static final Set<String> PNG_METADADOS = Set.of("eXIf", "tEXt", "zTXt", "iTXt", "tIME");

    private static final int TAG_ORIENTACAO = 0x0112;

    private SemMetadados() {
    }

    public static byte[] limpar(byte[] arquivo) {
        TipoArquivo tipo = TipoArquivo.detectar(arquivo).orElse(null);
        if (tipo == TipoArquivo.JPEG) {
            return jpeg(arquivo);
        }
        return tipo == TipoArquivo.PNG ? png(arquivo) : arquivo;
    }

    private static byte[] jpeg(byte[] a) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream(a.length);
        saida.write(a, 0, 2);
        boolean temImagem = false;
        int i = 2;
        while (i + 2 <= a.length) {
            if (byteEm(a, i) != 0xFF) {
                return a;
            }
            int marca = byteEm(a, i + 1);
            if (marca == 0xFF) {
                i++; // preenchimento permitido entre blocos
                continue;
            }
            if (marca == FIM) {
                // O que vem depois do fim (miniatura, vídeo da foto animada) traz metadados próprios: não vai.
                saida.write(a, i, 2);
                return saida.toByteArray();
            }
            if (i + 4 > a.length) {
                return a;
            }
            int tamanho = 2 + (byteEm(a, i + 2) << 8 | byteEm(a, i + 3));
            if (tamanho < 4 || i + tamanho > a.length) {
                return a;
            }
            if (marca == APP1) {
                byte[] orientacao = soOrientacao(a, i + 4, i + tamanho);
                saida.write(orientacao, 0, orientacao.length);
            } else if (fica(marca, a, i + 4)) {
                saida.write(a, i, tamanho);
            }
            i += tamanho;
            if (marca == INICIO_DOS_DADOS) {
                temImagem = true;
                int fimDosDados = proximaMarca(a, i);
                saida.write(a, i, fimDosDados - i);
                i = fimDosDados;
            }
        }
        // Foto cortada, sem a marca de fim: os navegadores ainda mostram o que chegou.
        return temImagem ? saida.toByteArray() : a;
    }

    /** Dos blocos de aplicativo, só os que mudam como a imagem aparece: JFIF, perfil de cor e Adobe. */
    private static boolean fica(int marca, byte[] a, int dados) {
        if (marca == COMENTARIO) {
            return false;
        }
        if (marca < APP0 || marca > APP15) {
            return true;
        }
        return marca == APP0 || marca == APP14 || (marca == APP2 && comeca(a, dados, "ICC_PROFILE"));
    }

    /** Dentro dos dados comprimidos, FF 00 é um byte FF e FF D0 a D7 são pontos de sincronismo: não são marcas. */
    private static int proximaMarca(byte[] a, int i) {
        while (i + 1 < a.length) {
            int seguinte = byteEm(a, i + 1);
            if (byteEm(a, i) == 0xFF && seguinte != 0 && seguinte != 0xFF && (seguinte < 0xD0 || seguinte > 0xD7)) {
                return i;
            }
            i++;
        }
        return a.length;
    }

    /** Um EXIF novo só com a orientação, ou nada se a foto já está de pé (ou o bloco é XMP, ou está quebrado). */
    private static byte[] soOrientacao(byte[] a, int inicio, int fim) {
        int orientacao = comeca(a, inicio, "Exif\0\0") ? lerOrientacao(ByteBuffer.wrap(a, inicio + 6, fim - inicio - 6).slice()) : 1;
        if (orientacao < 2 || orientacao > 8) {
            return new byte[0];
        }
        return ByteBuffer.allocate(36)
                .putShort((short) 0xFFE1).putShort((short) 34)
                .put("Exif\0\0".getBytes(StandardCharsets.US_ASCII))
                .putShort((short) 0x4D4D).putShort((short) 42).putInt(8)
                .putShort((short) 1)
                .putShort((short) TAG_ORIENTACAO).putShort((short) 3).putInt(1).putShort((short) orientacao).putShort((short) 0)
                .putInt(0)
                .array();
    }

    private static int lerOrientacao(ByteBuffer tiff) {
        try {
            tiff.order(tiff.getShort(0) == 0x4949 ? ByteOrder.LITTLE_ENDIAN : ByteOrder.BIG_ENDIAN);
            int diretorio = tiff.getInt(4);
            int entradas = Short.toUnsignedInt(tiff.getShort(diretorio));
            for (int n = 0; n < entradas; n++) {
                int entrada = diretorio + 2 + n * 12;
                if (Short.toUnsignedInt(tiff.getShort(entrada)) == TAG_ORIENTACAO) {
                    return tiff.getShort(entrada + 8);
                }
            }
        } catch (IndexOutOfBoundsException | BufferUnderflowException e) {
            // EXIF cortado ou mentindo o tamanho: sem orientação.
        }
        return 1;
    }

    private static byte[] png(byte[] a) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream(a.length);
        saida.write(a, 0, Math.min(PNG_CABECALHO, a.length));
        int i = PNG_CABECALHO;
        while (i + PNG_MOLDURA <= a.length) {
            int dados = ByteBuffer.wrap(a).getInt(i);
            if (dados < 0 || dados > a.length - i - PNG_MOLDURA) {
                return a;
            }
            String tipo = new String(a, i + 4, 4, StandardCharsets.US_ASCII);
            if (!PNG_METADADOS.contains(tipo)) {
                saida.write(a, i, dados + PNG_MOLDURA);
            }
            i += dados + PNG_MOLDURA;
            if ("IEND".equals(tipo)) {
                return saida.toByteArray();
            }
        }
        return a;
    }

    private static boolean comeca(byte[] a, int i, String texto) {
        byte[] esperado = texto.getBytes(StandardCharsets.US_ASCII);
        if (i + esperado.length > a.length) {
            return false;
        }
        for (int n = 0; n < esperado.length; n++) {
            if (a[i + n] != esperado[n]) {
                return false;
            }
        }
        return true;
    }

    private static int byteEm(byte[] a, int i) {
        return a[i] & 0xFF;
    }
}

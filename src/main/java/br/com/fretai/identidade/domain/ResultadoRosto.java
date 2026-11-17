package br.com.fretai.identidade.domain;

/**
 * O que o serviço de rosto mediu. Quem decide se aprova é o caso de uso, com os limiares configurados.
 *
 * @param confiancaVida chance de o rosto ser de verdade (o menor valor entre os quadros), de 0 a 1
 * @param similaridade  cosseno entre a selfie e a referência; nulo quando faltou rosto num dos lados
 * @param embedding     o rosto da selfie (média dos quadros), para guardar cifrado; nulo sem rosto na selfie
 */
public record ResultadoRosto(boolean rostoEncontrado, boolean vivo, double confiancaVida, Double similaridade,
                             byte[] embedding) {
}

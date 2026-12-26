package br.com.fretai.endereco.domain;

/**
 * O quanto o ponto do mapa é o endereço de verdade. O OpenStreetMap tem o número de poucos endereços daqui: na
 * maioria devolve um trecho qualquer da rua e, sem a rua, o centro da cidade.
 */
public enum PrecisaoDoPonto {

    /** O número foi achado, ou quem publicou marcou o ponto: é ali. */
    NUMERO(0),
    /** Algum trecho da rua. Avenida grande passa de 10 km, mas é o que cobre quase todas sem valer noutra cidade. */
    RUA(10),
    /** O centro da cidade, ou uma rodovia sem o quilômetro. */
    CIDADE(100);

    private final double margemKm;

    PrecisaoDoPonto(double margemKm) {
        this.margemKm = margemKm;
    }

    /** Até onde o endereço de verdade pode estar deste ponto. */
    public double margemKm() {
        return margemKm;
    }
}

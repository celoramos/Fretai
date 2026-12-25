package br.com.fretai.endereco.domain;

import java.util.Objects;

/**
 * Um ponto no mapa (WGS84, o mesmo sistema do GPS).
 *
 * @param precisao do ponto achado a partir de um endereço; GPS e ponto marcado por alguém são exatos
 */
public record Coordenadas(double latitude, double longitude, PrecisaoDoPonto precisao) {

    private static final double RAIO_MEDIO_TERRA_KM = 6371.0088;

    public Coordenadas {
        if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            throw new IllegalArgumentException("Coordenadas fora do intervalo válido: " + latitude + ", " + longitude);
        }
        Objects.requireNonNull(precisao);
    }

    public Coordenadas(double latitude, double longitude) {
        this(latitude, longitude, PrecisaoDoPonto.NUMERO);
    }

    /**
     * Dentro da mesma cidade, um ponto que é só o centro dela não mede nada: melhor o frete sem distância (e sem
     * piso) do que com uma inventada. Entre cidades, o centro serve.
     */
    public boolean medeAte(Coordenadas destino, boolean mesmaCidade) {
        return !mesmaCidade || (precisao != PrecisaoDoPonto.CIDADE && destino.precisao != PrecisaoDoPonto.CIDADE);
    }

    /** Distância em linha reta pela fórmula de Haversine. Sempre menor que a distância de estrada. */
    public double distanciaLinhaRetaKm(Coordenadas destino) {
        double dLat = Math.toRadians(destino.latitude - latitude);
        double dLon = Math.toRadians(destino.longitude - longitude);
        double a = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(Math.toRadians(latitude)) * Math.cos(Math.toRadians(destino.latitude))
                * Math.pow(Math.sin(dLon / 2), 2);
        return 2 * RAIO_MEDIO_TERRA_KM * Math.asin(Math.sqrt(a));
    }
}

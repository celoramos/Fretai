package br.com.fretai.documento.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface DocumentoRepository extends JpaRepository<Documento, UUID> {

    List<Documento> findByFreteIdOrderByCriadoEm(UUID freteId);

    List<Documento> findByVerificadoFalseAndRecusadoEmIsNullOrderByCriadoEm();

    @Query("SELECT DISTINCT d.tipo FROM Documento d WHERE d.motorista.id = :motoristaId AND d.verificado = true")
    List<TipoDocumento> tiposVerificados(UUID motoristaId);

    /** O cofre: documentos do motorista que não são de um frete só. */
    List<Documento> findByMotoristaIdAndFreteIsNullOrderByCriadoEmDesc(UUID motoristaId);

    /** Verificados e com validade, de qualquer origem (cofre ou frete): a base do "está em dia?". */
    List<Documento> findByMotoristaIdAndVerificadoTrueAndValidoAteIsNotNull(UUID motoristaId);

    List<Documento> findByMotoristaIdAndVerificadoTrue(UUID motoristaId);

    /** Verificados que vencem até o limite e cujo dono ainda não foi avisado. */
    @Query("""
            SELECT d FROM Documento d
            WHERE d.verificado = true AND d.avisoVencimentoEm IS NULL
              AND d.validoAte BETWEEN :desde AND :ate
            ORDER BY d.validoAte""")
    List<Documento> vencendoSemAviso(LocalDate desde, LocalDate ate);

    /** Já existe outro deste tipo, verificado, que vale além desta data? Então o antigo não precisa de aviso. */
    boolean existsByMotoristaIdAndTipoAndVerificadoTrueAndValidoAteAfter(UUID motoristaId, TipoDocumento tipo,
                                                                         LocalDate data);
}

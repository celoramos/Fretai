package br.com.fretai.empresa.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UsuarioEmpresaRepository extends JpaRepository<UsuarioEmpresa, UUID> {

    /** Quem opera cada empresa ativa nessa situação, a que espera há mais tempo primeiro. */
    @Query("""
            SELECT u FROM UsuarioEmpresa u JOIN FETCH u.empresa e
            WHERE e.situacao = :situacao AND e.ativa = true
            ORDER BY e.situacaoEm""")
    List<UsuarioEmpresa> porSituacao(@Param("situacao") SituacaoEmpresa situacao);
}

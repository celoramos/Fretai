package br.com.fretai.shared.validacao;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Recusa senha fácil de adivinhar ou que já apareceu em vazamento. Só na hora de criar a senha: no login ela
 * não entra, para não trancar quem já tem conta. O tamanho é conferido pelo {@code @Size}, à parte.
 */
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = SenhaSeguraValidator.class)
public @interface SenhaSegura {

    String message() default "Essa senha é fácil de adivinhar ou já apareceu em vazamentos. Escolha outra.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}

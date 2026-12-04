package com.deltafinance.security;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Revoga os comprovantes de replay com escopo de privacidade de um titular.
 *
 * <p>Avança a geração e limpa os corpos anteriores na transação do expurgo; um rollback conserva a
 * geração. A chave permanece reservada, como revogada, até o TTL.
 */
@Component
public class IdempotencyReceiptRevocation {

  private final JdbcTemplate jdbcTemplate;

  public IdempotencyReceiptRevocation(JdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public void revoke(UUID userId) {
    jdbcTemplate.update(
        "insert into idempotency_privacy_generation (user_id, generation) values (?, 1)"
            + " on conflict (user_id)"
            + " do update set generation = idempotency_privacy_generation.generation + 1",
        userId);
    jdbcTemplate.update(
        "update idempotency_key set response_body_enc = null"
            + " where user_id = ? and privacy_generation is not null",
        userId);
  }
}

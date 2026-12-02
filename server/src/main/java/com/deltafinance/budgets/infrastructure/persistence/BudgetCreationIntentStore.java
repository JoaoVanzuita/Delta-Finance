package com.deltafinance.budgets.infrastructure.persistence;

import com.deltafinance.shared.time.Clock;
import java.sql.Timestamp;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Vínculo durável entre a intenção de criação e a configuração que a atendeu.
 *
 * <p>Permanece após a exclusão física do limite para impedir que um replay antigo recrie o alvo ou
 * aceite uma configuração diferente.
 */
@Component
public class BudgetCreationIntentStore {

  private final JdbcTemplate jdbcTemplate;
  private final Clock clock;

  public BudgetCreationIntentStore(JdbcTemplate jdbcTemplate, Clock clock) {
    this.jdbcTemplate = jdbcTemplate;
    this.clock = clock;
  }

  public Optional<UUID> findLimitId(UUID userId, UUID intentId) {
    return jdbcTemplate
        .query(
            "select limit_id from monthly_budget_creation_intent where user_id = ? and intent_id = ?",
            (rs, rowNum) -> rs.getObject("limit_id", UUID.class),
            userId,
            intentId)
        .stream()
        .findFirst();
  }

  public void bind(UUID userId, UUID intentId, UUID limitId) {
    jdbcTemplate.update(
        """
        insert into monthly_budget_creation_intent (user_id, intent_id, limit_id, created_at)
        values (?, ?, ?, ?)
        on conflict (user_id, intent_id) do nothing
        """,
        userId,
        intentId,
        limitId,
        Timestamp.from(clock.now()));
  }
}

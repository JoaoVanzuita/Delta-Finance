package com.deltafinance.recurring.infrastructure.persistence;

import com.deltafinance.recurring.domain.AmountMode;
import com.deltafinance.recurring.domain.Availability;
import com.deltafinance.recurring.domain.Direction;
import com.deltafinance.recurring.domain.Frequency;
import com.deltafinance.recurring.domain.MatchOrigin;
import com.deltafinance.recurring.domain.MatchState;
import com.deltafinance.recurring.domain.OccurrenceState;
import com.deltafinance.recurring.domain.RecurringMatch;
import com.deltafinance.recurring.domain.RecurringOccurrence;
import com.deltafinance.recurring.domain.RecurringRule;
import com.deltafinance.recurring.domain.RuleState;
import com.deltafinance.shared.time.Clock;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Component;

/**
 * Persistência da recorrência.
 *
 * <p>Toda consulta recebe o titular e filtra por conta, categoria e data antes de decifrar. As
 * únicas leituras sem titular são as páginas de manutenção, que devolvem apenas IDs de titulares.
 */
@Component
public class RecurringStore {

  private static final String OCCURRENCE_SELECT =
      "select o.id, o.user_id, o.rule_id, o.expected_on, o.name_enc, o.amount_mode, o.amount_enc,"
          + " o.currency, o.direction, o.account_id, o.category_id, o.availability, o.skipped_at,"
          + " o.version, m.id as match_id, m.transaction_id as match_transaction_id,"
          + " m.origin as match_origin, m.state as match_state, m.version as match_version,"
          + " m.observed_revision, m.observed_posted_on, m.observed_amount_enc,"
          + " m.reason as match_reason, m.decided_at"
          + " from recurring_occurrence o"
          + " left join recurring_match m on m.user_id = o.user_id and m.occurrence_id = o.id"
          + " and m.state = 'ACTIVE'";

  private static final String MATCH_SELECT =
      "select id as match_id, user_id, occurrence_id, transaction_id as match_transaction_id,"
          + " origin as match_origin, state as match_state, version as match_version,"
          + " observed_revision, observed_posted_on, observed_amount_enc, reason as match_reason,"
          + " decided_at from recurring_match";

  private final JdbcTemplate jdbc;
  private final RecurringEncryptedFields fields;
  private final Clock clock;

  public RecurringStore(JdbcTemplate jdbc, RecurringEncryptedFields fields, Clock clock) {
    this.jdbc = jdbc;
    this.fields = fields;
    this.clock = clock;
  }

  // ---- preferência ---------------------------------------------------------------------------

  public record Preference(
      UUID userId,
      int horizonDays,
      long version,
      LocalDate maintainedOn,
      LocalDate maintainedThrough,
      LocalDate gapFrom,
      LocalDate gapTo) {}

  public void ensurePreference(UUID userId) {
    Timestamp now = now();
    jdbc.update(
        "insert into recurring_preference (id, user_id, created_at, updated_at)"
            + " values (?, ?, ?, ?) on conflict (user_id) do nothing",
        UUID.randomUUID(),
        userId,
        now,
        now);
  }

  /**
   * Serializa os comandos da agenda do titular.
   *
   * <p>É uma atualização, e não apenas um {@code for update}: em isolamento serializável a disputa
   * falha e é repetida com um snapshot novo.
   */
  public void lockPreference(UUID userId) {
    jdbc.update("update recurring_preference set updated_at = ? where user_id = ?", now(), userId);
  }

  public Optional<Preference> findPreference(UUID userId) {
    return jdbc
        .query(
            "select user_id, horizon_days, version, maintained_on, maintained_through, gap_from,"
                + " gap_to from recurring_preference where user_id = ?",
            (rs, row) ->
                new Preference(
                    userId,
                    rs.getInt("horizon_days"),
                    rs.getLong("version"),
                    date(rs, "maintained_on"),
                    date(rs, "maintained_through"),
                    date(rs, "gap_from"),
                    date(rs, "gap_to")),
            userId)
        .stream()
        .findFirst();
  }

  public void updateHorizon(UUID userId, int horizonDays) {
    jdbc.update(
        "update recurring_preference set horizon_days = ?, version = version + 1, updated_at = ?"
            + " where user_id = ?",
        horizonDays,
        now(),
        userId);
  }

  public void updateMaintenance(
      UUID userId, LocalDate on, LocalDate through, LocalDate gapFrom, LocalDate gapTo) {
    jdbc.update(
        "update recurring_preference set maintained_on = ?, maintained_through = ?, gap_from = ?,"
            + " gap_to = ?, updated_at = ? where user_id = ?",
        sql(on),
        sql(through),
        sql(gapFrom),
        sql(gapTo),
        now(),
        userId);
  }

  /** Titulares com janela vencida, em páginas estáveis. */
  public List<UUID> usersPendingMaintenance(LocalDate today, UUID after, int limit) {
    return jdbc.queryForList(
        "select user_id from recurring_preference"
            + " where (maintained_on is null or maintained_on < ?) and user_id > ?"
            + " order by user_id limit ?",
        UUID.class,
        sql(today),
        after,
        limit);
  }

  public List<UUID> usersWithActiveMatches(UUID after, int limit) {
    return jdbc.queryForList(
        "select distinct user_id from recurring_match where state = 'ACTIVE' and user_id > ?"
            + " order by user_id limit ?",
        UUID.class,
        after,
        limit);
  }

  // ---- regras --------------------------------------------------------------------------------

  /** Regra com os metadados de criação usados na paginação e no replay da intenção. */
  public record StoredRule(RecurringRule rule, Instant createdAt, byte[] intentHash) {}

  public boolean insertRule(RecurringRule rule, byte[] intentHash) {
    RecurringRule.Terms terms = rule.terms();
    Timestamp now = now();
    return jdbc.update(
            "insert into recurring_rule (id, user_id, version, state, effective_on,"
                + " first_expected_on, frequency, account_id, category_id, currency, direction,"
                + " name_enc, amount_mode, amount_enc, intent_hash, created_at, updated_at)"
                + " values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
                + " on conflict (id) do nothing",
            rule.id(),
            rule.userId(),
            rule.version(),
            rule.state().name(),
            sql(rule.effectiveOn()),
            sql(terms.firstExpectedOn()),
            terms.frequency().name(),
            terms.accountId(),
            terms.categoryId(),
            terms.currency(),
            terms.direction().name(),
            fields.seal(
                rule.userId(), RecurringEncryptedFields.RULE, "name", rule.id(), terms.name()),
            terms.amountMode().name(),
            fields.sealAmount(
                rule.userId(), RecurringEncryptedFields.RULE, "amount", rule.id(), terms.amount()),
            intentHash,
            now,
            now)
        == 1;
  }

  public void updateRule(RecurringRule rule) {
    RecurringRule.Terms terms = rule.terms();
    jdbc.update(
        "update recurring_rule set version = ?, state = ?, effective_on = ?, first_expected_on = ?,"
            + " frequency = ?, account_id = ?, category_id = ?, currency = ?, direction = ?,"
            + " name_enc = ?, amount_mode = ?, amount_enc = ?, updated_at = ?"
            + " where user_id = ? and id = ?",
        rule.version(),
        rule.state().name(),
        sql(rule.effectiveOn()),
        sql(terms.firstExpectedOn()),
        terms.frequency().name(),
        terms.accountId(),
        terms.categoryId(),
        terms.currency(),
        terms.direction().name(),
        fields.seal(rule.userId(), RecurringEncryptedFields.RULE, "name", rule.id(), terms.name()),
        terms.amountMode().name(),
        fields.sealAmount(
            rule.userId(), RecurringEncryptedFields.RULE, "amount", rule.id(), terms.amount()),
        now(),
        rule.userId(),
        rule.id());
  }

  public Optional<StoredRule> findRule(UUID userId, UUID ruleId) {
    return jdbc
        .query(
            "select * from recurring_rule where user_id = ? and id = ?",
            ruleMapper(),
            userId,
            ruleId)
        .stream()
        .findFirst();
  }

  public List<StoredRule> activeRules(UUID userId) {
    return jdbc.query(
        "select * from recurring_rule where user_id = ? and state = 'ACTIVE'"
            + " order by created_at, id",
        ruleMapper(),
        userId);
  }

  public List<StoredRule> listRules(
      UUID userId,
      RuleState state,
      UUID accountId,
      UUID categoryId,
      Instant afterCreatedAt,
      UUID afterId,
      int limit) {
    StringBuilder query = new StringBuilder("select * from recurring_rule where user_id = ?");
    List<Object> args = new ArrayList<>();
    args.add(userId);
    if (state != null) {
      query.append(" and state = ?");
      args.add(state.name());
    }
    if (accountId != null) {
      query.append(" and account_id = ?");
      args.add(accountId);
    }
    if (categoryId != null) {
      query.append(" and category_id = ?");
      args.add(categoryId);
    }
    if (afterId != null) {
      query.append(" and (created_at, id) > (?, ?)");
      args.add(Timestamp.from(afterCreatedAt));
      args.add(afterId);
    }
    query.append(" order by created_at, id limit ?");
    args.add(limit);
    return jdbc.query(query.toString(), ruleMapper(), args.toArray());
  }

  private RowMapper<StoredRule> ruleMapper() {
    return (rs, row) -> {
      UUID id = uuid(rs, "id");
      UUID userId = uuid(rs, "user_id");
      RecurringRule.Terms terms =
          new RecurringRule.Terms(
              fields.open(
                  userId, RecurringEncryptedFields.RULE, "name", id, rs.getBytes("name_enc")),
              Direction.valueOf(rs.getString("direction")),
              uuid(rs, "account_id"),
              rs.getString("currency"),
              uuid(rs, "category_id"),
              Frequency.valueOf(rs.getString("frequency")),
              date(rs, "first_expected_on"),
              AmountMode.valueOf(rs.getString("amount_mode")),
              fields.openAmount(
                  userId, RecurringEncryptedFields.RULE, "amount", id, rs.getBytes("amount_enc")));
      return new StoredRule(
          new RecurringRule(
              id,
              userId,
              rs.getLong("version"),
              RuleState.valueOf(rs.getString("state")),
              date(rs, "effective_on"),
              terms),
          rs.getTimestamp("created_at").toInstant(),
          rs.getBytes("intent_hash"));
    };
  }

  // ---- ocorrências ---------------------------------------------------------------------------

  /** Copia os termos vigentes; a data já materializada conserva o seu registro. */
  public void insertOccurrence(RecurringRule rule, LocalDate expectedOn) {
    UUID id = UUID.randomUUID();
    RecurringRule.Terms terms = rule.terms();
    Timestamp now = now();
    jdbc.update(
        "insert into recurring_occurrence (id, user_id, rule_id, expected_on, rule_version,"
            + " name_enc, amount_mode, amount_enc, currency, direction, account_id, category_id,"
            + " availability, created_at, updated_at)"
            + " values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)"
            + " on conflict (rule_id, expected_on) do nothing",
        id,
        rule.userId(),
        rule.id(),
        sql(expectedOn),
        rule.version(),
        fields.seal(rule.userId(), RecurringEncryptedFields.OCCURRENCE, "name", id, terms.name()),
        terms.amountMode().name(),
        fields.sealAmount(
            rule.userId(), RecurringEncryptedFields.OCCURRENCE, "amount", id, terms.amount()),
        terms.currency(),
        terms.direction().name(),
        terms.accountId(),
        terms.categoryId(),
        now,
        now);
  }

  public void updateOccurrenceTerms(RecurringRule rule, UUID occurrenceId) {
    RecurringRule.Terms terms = rule.terms();
    jdbc.update(
        "update recurring_occurrence set rule_version = ?, name_enc = ?, amount_mode = ?,"
            + " amount_enc = ?, currency = ?, direction = ?, account_id = ?, category_id = ?,"
            + " version = version + 1, updated_at = ? where user_id = ? and id = ?",
        rule.version(),
        fields.seal(
            rule.userId(), RecurringEncryptedFields.OCCURRENCE, "name", occurrenceId, terms.name()),
        terms.amountMode().name(),
        fields.sealAmount(
            rule.userId(),
            RecurringEncryptedFields.OCCURRENCE,
            "amount",
            occurrenceId,
            terms.amount()),
        terms.currency(),
        terms.direction().name(),
        terms.accountId(),
        terms.categoryId(),
        now(),
        rule.userId(),
        occurrenceId);
  }

  public void updateAvailability(UUID userId, UUID occurrenceId, Availability availability) {
    jdbc.update(
        "update recurring_occurrence set availability = ?, updated_at = ?"
            + " where user_id = ? and id = ?",
        availability.name(),
        now(),
        userId,
        occurrenceId);
  }

  public void setSkipped(UUID userId, UUID occurrenceId, boolean skipped) {
    jdbc.update(
        "update recurring_occurrence set skipped_at = ?, version = version + 1, updated_at = ?"
            + " where user_id = ? and id = ?",
        skipped ? now() : null,
        now(),
        userId,
        occurrenceId);
  }

  public void touchOccurrence(UUID userId, UUID occurrenceId) {
    jdbc.update(
        "update recurring_occurrence set version = version + 1, updated_at = ?"
            + " where user_id = ? and id = ?",
        now(),
        userId,
        occurrenceId);
  }

  public Optional<RecurringOccurrence> findOccurrence(UUID userId, UUID occurrenceId) {
    return jdbc
        .query(
            OCCURRENCE_SELECT + " where o.user_id = ? and o.id = ?",
            occurrenceMapper(),
            userId,
            occurrenceId)
        .stream()
        .findFirst();
  }

  /** Datas de hoje em diante de uma regra, inclusive as retiradas de circulação. */
  public List<RecurringOccurrence> occurrencesFrom(UUID userId, UUID ruleId, LocalDate from) {
    return jdbc.query(
        OCCURRENCE_SELECT
            + " where o.user_id = ? and o.rule_id = ? and o.expected_on >= ?"
            + " order by o.expected_on",
        occurrenceMapper(),
        userId,
        ruleId,
        sql(from));
  }

  /** Filtros da agenda; {@code null} não restringe. */
  public record AgendaFilter(
      LocalDate from,
      LocalDate to,
      UUID accountId,
      UUID categoryId,
      Direction direction,
      String currency,
      OccurrenceState state) {}

  /** Visíveis: vigentes ou com decisão, ordenadas por data e ID. */
  public List<RecurringOccurrence> agenda(
      UUID userId,
      AgendaFilter filter,
      LocalDate today,
      LocalDate afterDate,
      UUID afterId,
      int limit) {
    StringBuilder query =
        new StringBuilder(OCCURRENCE_SELECT)
            .append(" where o.user_id = ? and o.expected_on >= ? and o.expected_on <= ?")
            .append(
                " and (o.availability = 'ACTIVE' or m.id is not null or o.skipped_at is not null)");
    List<Object> args = new ArrayList<>(List.of(userId, sql(filter.from()), sql(filter.to())));
    if (filter.accountId() != null) {
      query.append(" and o.account_id = ?");
      args.add(filter.accountId());
    }
    if (filter.categoryId() != null) {
      query.append(" and o.category_id = ?");
      args.add(filter.categoryId());
    }
    if (filter.direction() != null) {
      query.append(" and o.direction = ?");
      args.add(filter.direction().name());
    }
    if (filter.currency() != null) {
      query.append(" and o.currency = ?");
      args.add(filter.currency());
    }
    if (filter.state() != null) {
      switch (filter.state()) {
        case MATCHED -> query.append(" and m.id is not null");
        case SKIPPED -> query.append(" and m.id is null and o.skipped_at is not null");
        case UPCOMING, DUE, OVERDUE -> {
          String comparison =
              filter.state() == OccurrenceState.UPCOMING
                  ? ">"
                  : filter.state() == OccurrenceState.DUE ? "=" : "<";
          query
              .append(" and m.id is null and o.skipped_at is null and o.expected_on ")
              .append(comparison)
              .append(" ?");
          args.add(sql(today));
        }
        default -> throw new IllegalStateException("estado não filtrável");
      }
    }
    if (afterId != null) {
      query.append(" and (o.expected_on, o.id) > (?, ?)");
      args.add(sql(afterDate));
      args.add(afterId);
    }
    query.append(" order by o.expected_on, o.id limit ?");
    args.add(limit);
    return jdbc.query(query.toString(), occurrenceMapper(), args.toArray());
  }

  private RowMapper<RecurringOccurrence> occurrenceMapper() {
    return (rs, row) -> {
      UUID id = uuid(rs, "id");
      UUID userId = uuid(rs, "user_id");
      RecurringMatch match = uuid(rs, "match_id") == null ? null : match(rs, userId, id);
      return new RecurringOccurrence(
          id,
          uuid(rs, "rule_id"),
          date(rs, "expected_on"),
          fields.open(
              userId, RecurringEncryptedFields.OCCURRENCE, "name", id, rs.getBytes("name_enc")),
          AmountMode.valueOf(rs.getString("amount_mode")),
          fields.openAmount(
              userId, RecurringEncryptedFields.OCCURRENCE, "amount", id, rs.getBytes("amount_enc")),
          rs.getString("currency"),
          Direction.valueOf(rs.getString("direction")),
          uuid(rs, "account_id"),
          uuid(rs, "category_id"),
          Availability.valueOf(rs.getString("availability")),
          rs.getTimestamp("skipped_at") != null,
          rs.getLong("version"),
          match);
    };
  }

  // ---- vínculos ------------------------------------------------------------------------------

  public void insertMatch(UUID userId, RecurringMatch match) {
    Timestamp now = now();
    jdbc.update(
        "insert into recurring_match (id, user_id, occurrence_id, transaction_id, origin, state,"
            + " version, criterion_version, observed_revision, observed_posted_on,"
            + " observed_amount_enc, decided_at, created_at, updated_at)"
            + " values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        match.id(),
        userId,
        match.occurrenceId(),
        match.transactionId(),
        match.origin().name(),
        match.state().name(),
        match.version(),
        RecurringMatch.CRITERION_VERSION,
        match.observedRevision(),
        sql(match.observedPostedOn()),
        fields.sealAmount(
            userId,
            RecurringEncryptedFields.MATCH,
            "observed_amount",
            match.id(),
            match.observedAmount()),
        Timestamp.from(match.decidedAt()),
        now,
        now);
  }

  public void endMatch(UUID userId, UUID matchId, MatchState state, String reason) {
    jdbc.update(
        "update recurring_match set state = ?, version = version + 1, reason = ?, ended_at = ?,"
            + " updated_at = ? where user_id = ? and id = ?",
        state.name(),
        reason,
        now(),
        now(),
        userId,
        matchId);
  }

  public Optional<RecurringMatch> findMatch(UUID userId, UUID matchId) {
    return matches(MATCH_SELECT + " where user_id = ? and id = ?", userId, matchId).stream()
        .findFirst();
  }

  public List<RecurringMatch> activeMatches(UUID userId) {
    return matches(MATCH_SELECT + " where user_id = ? and state = 'ACTIVE' order by id", userId);
  }

  public Optional<RecurringMatch> activeMatchByTransaction(UUID userId, UUID transactionId) {
    return matches(
            MATCH_SELECT + " where user_id = ? and transaction_id = ? and state = 'ACTIVE'",
            userId,
            transactionId)
        .stream()
        .findFirst();
  }

  public List<UUID> activeTransactionIds(UUID userId) {
    return jdbc.queryForList(
        "select transaction_id from recurring_match where user_id = ? and state = 'ACTIVE'",
        UUID.class,
        userId);
  }

  public List<UUID> ignoredTransactionIds(UUID userId, UUID occurrenceId) {
    return jdbc.queryForList(
        "select transaction_id from recurring_match where user_id = ? and occurrence_id = ?"
            + " and state = 'IGNORED' and transaction_id is not null",
        UUID.class,
        userId,
        occurrenceId);
  }

  /** Pares vetados para nova automação: ignorados pelo titular ou desfeitos de vínculo AUTO. */
  public List<UUID> vetoedAutoTransactionIds(UUID userId, UUID occurrenceId) {
    return jdbc.queryForList(
        "select transaction_id from recurring_match where user_id = ? and occurrence_id = ?"
            + " and transaction_id is not null"
            + " and (state = 'IGNORED' or (state = 'UNDONE' and origin = 'AUTO'))",
        UUID.class,
        userId,
        occurrenceId);
  }

  /** Vínculos de qualquer estado que citam os lançamentos. */
  public List<RecurringMatch> matchesByTransactions(UUID userId, Collection<UUID> transactionIds) {
    return matches(
        MATCH_SELECT + " where user_id = ? and transaction_id = any(?)",
        userId,
        transactionIds.toArray(UUID[]::new));
  }

  /** Apaga as cópias da origem descartada; a decisão sobre a previsão permanece. */
  public void purgeSource(UUID userId, Collection<UUID> transactionIds) {
    jdbc.update(
        "update recurring_match set transaction_id = null, observed_posted_on = null,"
            + " observed_amount_enc = null, observed_revision = null, purged_at = ?, updated_at = ?"
            + " where user_id = ? and transaction_id = any(?) and state <> 'ACTIVE'",
        now(),
        now(),
        userId,
        transactionIds.toArray(UUID[]::new));
  }

  private List<RecurringMatch> matches(String query, Object... args) {
    return jdbc.query(
        query, (rs, row) -> match(rs, uuid(rs, "user_id"), uuid(rs, "occurrence_id")), args);
  }

  private RecurringMatch match(ResultSet rs, UUID userId, UUID occurrenceId) throws SQLException {
    UUID id = uuid(rs, "match_id");
    return new RecurringMatch(
        id,
        occurrenceId,
        uuid(rs, "match_transaction_id"),
        MatchOrigin.valueOf(rs.getString("match_origin")),
        MatchState.valueOf(rs.getString("match_state")),
        rs.getLong("match_version"),
        rs.getObject("observed_revision", Long.class),
        date(rs, "observed_posted_on"),
        fields.openAmount(
            userId,
            RecurringEncryptedFields.MATCH,
            "observed_amount",
            id,
            rs.getBytes("observed_amount_enc")),
        rs.getString("match_reason"),
        rs.getTimestamp("decided_at").toInstant());
  }

  // ---- histórico -----------------------------------------------------------------------------

  /** Registro de auditoria da decisão; {@code details} guarda somente os termos da regra. */
  public record HistoryRow(
      UUID id,
      UUID ruleId,
      UUID occurrenceId,
      UUID matchId,
      String action,
      String actor,
      long version,
      LocalDate effectiveOn,
      String reason,
      String details,
      Instant occurredAt,
      long sequence,
      LocalDate expectedOn,
      UUID transactionId,
      LocalDate observedPostedOn,
      java.math.BigDecimal observedAmount) {}

  public void insertHistory(
      UUID userId,
      UUID ruleId,
      UUID occurrenceId,
      UUID matchId,
      String action,
      String actor,
      long version,
      LocalDate effectiveOn,
      String reason,
      String details) {
    UUID id = UUID.randomUUID();
    jdbc.update(
        "insert into recurring_history (id, user_id, rule_id, occurrence_id, match_id, action,"
            + " actor, version, effective_on, reason, details_enc, occurred_at)"
            + " values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        id,
        userId,
        ruleId,
        occurrenceId,
        matchId,
        action,
        actor,
        version,
        sql(effectiveOn),
        reason,
        fields.seal(userId, RecurringEncryptedFields.HISTORY, "details", id, details),
        now());
  }

  public List<HistoryRow> history(
      UUID userId,
      UUID ruleId,
      UUID occurrenceId,
      Instant from,
      Instant toExclusive,
      Long beforeSequence,
      int limit) {
    StringBuilder query =
        new StringBuilder(
            "select h.*, o.expected_on, m.transaction_id, m.observed_posted_on,"
                + " m.observed_amount_enc from recurring_history h"
                + " left join recurring_occurrence o"
                + " on o.user_id = h.user_id and o.id = h.occurrence_id"
                + " left join recurring_match m on m.user_id = h.user_id and m.id = h.match_id"
                + " where h.user_id = ? and h.rule_id = ?");
    List<Object> args = new ArrayList<>(List.of(userId, ruleId));
    if (occurrenceId != null) {
      query.append(" and h.occurrence_id = ?");
      args.add(occurrenceId);
    }
    if (from != null) {
      query.append(" and h.occurred_at >= ?");
      args.add(Timestamp.from(from));
    }
    if (toExclusive != null) {
      query.append(" and h.occurred_at < ?");
      args.add(Timestamp.from(toExclusive));
    }
    if (beforeSequence != null) {
      query.append(
          " and (h.occurred_at, h.sequence) < (select b.occurred_at, b.sequence"
              + " from recurring_history b where b.user_id = h.user_id and b.sequence = ?)");
      args.add(beforeSequence);
    }
    query.append(" order by h.occurred_at desc, h.sequence desc limit ?");
    args.add(limit);
    return jdbc.query(
        query.toString(),
        (rs, row) -> {
          UUID id = uuid(rs, "id");
          UUID matchId = uuid(rs, "match_id");
          byte[] observed = rs.getBytes("observed_amount_enc");
          return new HistoryRow(
              id,
              uuid(rs, "rule_id"),
              uuid(rs, "occurrence_id"),
              matchId,
              rs.getString("action"),
              rs.getString("actor"),
              rs.getLong("version"),
              date(rs, "effective_on"),
              rs.getString("reason"),
              fields.open(
                  userId,
                  RecurringEncryptedFields.HISTORY,
                  "details",
                  id,
                  rs.getBytes("details_enc")),
              rs.getTimestamp("occurred_at").toInstant(),
              rs.getLong("sequence"),
              date(rs, "expected_on"),
              uuid(rs, "transaction_id"),
              date(rs, "observed_posted_on"),
              observed == null
                  ? null
                  : fields.openAmount(
                      userId,
                      RecurringEncryptedFields.MATCH,
                      "observed_amount",
                      matchId,
                      observed));
        },
        args.toArray());
  }

  private Timestamp now() {
    return Timestamp.from(clock.now());
  }

  private static UUID uuid(ResultSet rs, String column) throws SQLException {
    return rs.getObject(column, UUID.class);
  }

  private static LocalDate date(ResultSet rs, String column) throws SQLException {
    return rs.getObject(column, LocalDate.class);
  }

  private static Date sql(LocalDate date) {
    return date == null ? null : Date.valueOf(date);
  }
}

package com.deltafinance.recurring.application;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.categories.application.CategoryView;
import com.deltafinance.recurring.application.RecurringViews.RuleList;
import com.deltafinance.recurring.application.RecurringViews.RuleView;
import com.deltafinance.recurring.application.RecurringViews.Terms;
import com.deltafinance.recurring.domain.AmountMode;
import com.deltafinance.recurring.domain.Direction;
import com.deltafinance.recurring.domain.Frequency;
import com.deltafinance.recurring.domain.RecurringCalendar;
import com.deltafinance.recurring.domain.RecurringRule;
import com.deltafinance.recurring.domain.RuleState;
import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.security.OwnershipGuard;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/**
 * Cadastro, consulta e edição versionada de regras.
 *
 * <p>Os campos chegam como texto por nome: na edição, chave presente com valor nulo remove a
 * categoria ou a estimativa, e chave ausente preserva.
 */
@Service
public class RecurringRuleService {

  private static final Pattern DECIMAL = Pattern.compile("(0|[1-9][0-9]{0,11})(\\.[0-9]{1,2})?");
  private static final int MAX_NAME = 120;
  private static final LocalDate MIN_DATE = LocalDate.of(2000, 1, 1);
  private static final LocalDate MAX_DATE = LocalDate.of(2100, 12, 31);

  private final RecurringStore store;
  private final RecurringReferences references;
  private final RecurringTransactions transactions;
  private final OccurrenceGenerationService generation;
  private final OwnershipGuard ownershipGuard;
  private final IndexHmacService hmacService;
  private final JsonMapper jsonMapper;
  private final Clock clock;

  RecurringRuleService(
      RecurringStore store,
      RecurringReferences references,
      RecurringTransactions transactions,
      OccurrenceGenerationService generation,
      OwnershipGuard ownershipGuard,
      IndexHmacService hmacService,
      JsonMapper jsonMapper,
      Clock clock) {
    this.store = store;
    this.references = references;
    this.transactions = transactions;
    this.generation = generation;
    this.ownershipGuard = ownershipGuard;
    this.hmacService = hmacService;
    this.jsonMapper = jsonMapper;
    this.clock = clock;
  }

  /** O mesmo ID com a mesma intenção devolve a regra existente, sem criar outra. */
  public RuleView create(UUID userId, UUID ruleId, Map<String, String> input) {
    if (ruleId == null) {
      throw new ValidationException("ruleId", "Informe o identificador da intenção.");
    }
    byte[] intent = hmacService.hmac("recurring-intent", new TreeMap<>(input).toString());
    transactions.write(
        () -> {
          generation.lock(userId);
          var existing = store.findRule(userId, ruleId);
          if (existing.isPresent()) {
            if (!MessageDigest.isEqual(existing.get().intentHash(), intent)) {
              throw RecurringErrors.versionConflict();
            }
            return null;
          }
          RecurringRule.Terms terms = terms(userId, input, null);
          LocalDate today = clock.today();
          RecurringRule rule = new RecurringRule(ruleId, userId, 1, RuleState.ACTIVE, today, terms);
          if (!store.insertRule(rule, intent)) {
            throw RecurringErrors.versionConflict();
          }
          record(rule, "CREATED", "OWNER");
          generation.generateLocked(userId);
          return null;
        });
    return get(userId, ruleId);
  }

  public RuleView get(UUID userId, UUID ruleId) {
    generation.ensureWindow(userId);
    RecurringStore.StoredRule stored = require(userId, ruleId);
    return view(userId, stored.rule(), references.load(userId));
  }

  public RuleList list(
      UUID userId, String state, UUID accountId, UUID categoryId, String cursor, int pageSize) {
    generation.ensureWindow(userId);
    RuleState parsed = state == null ? null : parse(RuleState.class, state, "state");
    RecurringReferences.Snapshot snapshot = references.load(userId);
    requireOwned(snapshot, accountId, categoryId);
    if (pageSize < 1 || pageSize > 100) {
      throw new ValidationException("pageSize", "Use de 1 a 100 itens por página.");
    }
    UUID afterId = null;
    java.time.Instant afterCreatedAt = null;
    if (cursor != null) {
      afterId = parseId(cursor, "cursor");
      afterCreatedAt =
          store
              .findRule(userId, afterId)
              .orElseThrow(() -> new ValidationException("cursor", "Cursor inválido."))
              .createdAt();
    }
    List<RecurringStore.StoredRule> rows =
        store.listRules(
            userId, parsed, accountId, categoryId, afterCreatedAt, afterId, pageSize + 1);
    boolean more = rows.size() > pageSize;
    List<RecurringStore.StoredRule> page = more ? rows.subList(0, pageSize) : rows;
    return new RuleList(
        page.stream().map(stored -> view(userId, stored.rule(), snapshot)).toList(),
        more ? page.getLast().rule().id().toString() : null);
  }

  /** Edita desde hoje: futuras abertas são recalculadas; passadas e decisões são preservadas. */
  public RuleView edit(
      UUID userId, UUID ruleId, Map<String, String> changes, Long expectedVersion) {
    require(userId, ruleId);
    transactions.write(
        () -> {
          generation.lock(userId);
          RecurringRule current = require(userId, ruleId).rule();
          if (expectedVersion == null || current.version() != expectedVersion) {
            throw RecurringErrors.versionConflict();
          }
          if (current.state() == RuleState.ENDED) {
            throw RecurringErrors.versionConflict();
          }
          RecurringRule.Terms terms = terms(userId, changes, current.terms());
          LocalDate today = clock.today();
          RecurringRule edited =
              new RecurringRule(
                  ruleId, userId, current.version() + 1, current.state(), today, terms);
          store.updateRule(edited);
          record(edited, "EDITED", "OWNER");
          generation.refreshOpenTerms(edited, today);
          generation.synchronize(edited, today, generation.windowEnd(userId, today));
          return null;
        });
    return get(userId, ruleId);
  }

  RecurringStore.StoredRule require(UUID userId, UUID ruleId) {
    return ownershipGuard.require(
        userId, "recurring_rule", ruleId, () -> store.findRule(userId, ruleId));
  }

  /** Registra a revisão com os termos cifrados, para reconstruir a vigência. */
  void record(RecurringRule rule, String action, String actor) {
    RecurringRule.Terms terms = rule.terms();
    Terms snapshot =
        new Terms(
            terms.name(),
            terms.direction().name(),
            terms.currency(),
            terms.frequency().name(),
            terms.firstExpectedOn(),
            terms.amountMode().name(),
            terms.amount() == null ? null : Money.plain(terms.amount()));
    store.insertHistory(
        rule.userId(),
        rule.id(),
        null,
        null,
        action,
        actor,
        rule.version(),
        rule.effectiveOn(),
        null,
        jsonMapper.writeValueAsString(snapshot));
  }

  private RuleView view(UUID userId, RecurringRule rule, RecurringReferences.Snapshot snapshot) {
    RecurringRule.Terms terms = rule.terms();
    LocalDate today = clock.today();
    boolean active = rule.state() == RuleState.ACTIVE;
    return new RuleView(
        rule.id(),
        rule.version(),
        rule.state().name(),
        rule.effectiveOn(),
        terms.name(),
        terms.direction().name(),
        terms.accountId(),
        snapshot.account(terms.accountId()),
        terms.currency(),
        terms.categoryId(),
        snapshot.category(terms.categoryId()),
        terms.frequency().name(),
        terms.firstExpectedOn(),
        terms.amountMode().name(),
        terms.amount() == null ? null : Money.plain(terms.amount()),
        active ? RecurringCalendar.next(terms.frequency(), terms.firstExpectedOn(), today) : null,
        active ? today : null,
        active ? generation.windowEnd(userId, today) : null,
        switch (rule.state()) {
          case ACTIVE -> List.of("EDIT", "PAUSE", "END");
          case PAUSED -> List.of("EDIT", "RESUME", "END");
          case ENDED -> List.of();
        });
  }

  private RecurringRule.Terms terms(
      UUID userId, Map<String, String> input, RecurringRule.Terms current) {
    Map<String, String> merged = new HashMap<>();
    if (current != null) {
      merged.put("name", current.name());
      merged.put("direction", current.direction().name());
      merged.put("accountId", current.accountId().toString());
      merged.put("currency", current.currency());
      merged.put("categoryId", Objects.toString(current.categoryId(), null));
      merged.put("frequency", current.frequency().name());
      merged.put("firstExpectedOn", current.firstExpectedOn().toString());
      merged.put("amountMode", current.amountMode().name());
      merged.put("amount", current.amount() == null ? null : Money.plain(current.amount()));
    }
    merged.putAll(input);

    String name = merged.get("name") == null ? "" : merged.get("name").strip();
    if (name.isEmpty() || name.length() > MAX_NAME) {
      throw new ValidationException("name", "Informe um nome com até 120 caracteres.");
    }
    Direction direction = parse(Direction.class, merged.get("direction"), "direction");
    Frequency frequency = parse(Frequency.class, merged.get("frequency"), "frequency");
    AmountMode mode = parse(AmountMode.class, merged.get("amountMode"), "amountMode");
    LocalDate first = parseDate(merged.get("firstExpectedOn"));
    BigDecimal amount = parseAmount(merged.get("amount"), mode);

    RecurringReferences.Snapshot snapshot = references.load(userId);
    UUID accountId = parseId(merged.get("accountId"), "accountId");
    AccountView account = snapshot.accounts().get(accountId);
    if (account == null) {
      if (current != null && current.accountId().equals(accountId)) {
        throw new ValidationException("accountId", "Escolha outra conta bancária.");
      }
      throw new NotFoundException();
    }
    String currency =
        merged.get("currency") == null ? "" : merged.get("currency").toUpperCase(Locale.ROOT);
    if (!currency.equalsIgnoreCase(account.currency())) {
      throw new ValidationException("currency", "Use a moeda da conta bancária.");
    }

    UUID categoryId =
        merged.get("categoryId") == null ? null : parseId(merged.get("categoryId"), "categoryId");
    boolean categoryChosen =
        categoryId != null
            && (current == null
                || !categoryId.equals(current.categoryId())
                || direction != current.direction());
    if (categoryChosen) {
      CategoryView category = snapshot.categories().get(categoryId);
      if (category == null) {
        throw new NotFoundException();
      }
      String incompatible = direction == Direction.INCOME ? "EXPENSE" : "INCOME";
      if (!category.active()
          || category.kind().equals(incompatible)
          || category.kind().equals("TRANSFER")) {
        throw new ValidationException(
            "categoryId", "Escolha uma categoria ativa e compatível com o sentido.");
      }
    }
    return new RecurringRule.Terms(
        name, direction, accountId, currency, categoryId, frequency, first, mode, amount);
  }

  private static BigDecimal parseAmount(String value, AmountMode mode) {
    if (value == null || value.isBlank()) {
      if (mode == AmountMode.FIXED) {
        throw new ValidationException("amount", "Informe um valor maior que zero.");
      }
      return null;
    }
    if (!DECIMAL.matcher(value.strip()).matches()) {
      throw new ValidationException("amount", "Informe um valor maior que zero.");
    }
    BigDecimal amount = new BigDecimal(value.strip());
    if (amount.signum() <= 0) {
      throw new ValidationException("amount", "Informe um valor maior que zero.");
    }
    return Money.scaled(amount);
  }

  private static LocalDate parseDate(String value) {
    try {
      LocalDate date = LocalDate.parse(Objects.requireNonNullElse(value, ""));
      if (date.isBefore(MIN_DATE) || date.isAfter(MAX_DATE)) {
        throw new ValidationException("firstExpectedOn", "Informe uma data entre 2000 e 2100.");
      }
      return date;
    } catch (DateTimeParseException exception) {
      throw new ValidationException("firstExpectedOn", "Informe a data no formato AAAA-MM-DD.");
    }
  }

  private static UUID parseId(String value, String field) {
    try {
      return UUID.fromString(Objects.requireNonNullElse(value, ""));
    } catch (IllegalArgumentException exception) {
      throw new ValidationException(field, "Identificador inválido.");
    }
  }

  private static <E extends Enum<E>> E parse(Class<E> type, String value, String field) {
    try {
      return Enum.valueOf(type, Objects.requireNonNullElse(value, ""));
    } catch (IllegalArgumentException exception) {
      throw new ValidationException(field, "Escolha uma opção válida.");
    }
  }

  /** Filtros por conta e categoria alheias respondem como inexistentes. */
  static void requireOwned(RecurringReferences.Snapshot snapshot, UUID accountId, UUID categoryId) {
    if (accountId != null && !snapshot.accounts().containsKey(accountId)
        || categoryId != null && !snapshot.categories().containsKey(categoryId)) {
      throw new NotFoundException();
    }
  }
}

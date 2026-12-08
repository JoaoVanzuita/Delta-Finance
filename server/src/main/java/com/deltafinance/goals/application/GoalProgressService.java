package com.deltafinance.goals.application;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.goals.domain.FinancialGoal;
import com.deltafinance.goals.domain.GoalSourceType;
import com.deltafinance.goals.domain.GoalStatus;
import com.deltafinance.investments.application.InvestmentHoldingView;
import com.deltafinance.investments.application.InvestmentQueryService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Cálculo autoritativo do progresso de uma meta com fonte exclusiva.
 *
 * <p>Conta de saldo e posição em BRL usam a totalidade do saldo observado. A meta manual usa a
 * quantia informada pelo titular. Zero conhecido é diferente de valor indisponível; valores
 * negativos conhecidos produzem zero guardado com indicação própria. Nenhuma quantia é
 * redistribuída entre metas.
 */
@Service
public class GoalProgressService {

  public static final String TABLE = "financial_goal";
  public static final String MANUAL_AMOUNT_COLUMN = "manual_amount";
  public static final String FROZEN_AMOUNT_COLUMN = "frozen_amount";

  private static final BigDecimal HUNDRED = new BigDecimal("100");
  private static final Set<String> BALANCE_ACCOUNT_TYPES = Set.of("BANK", "CASH", "WALLET");
  private static final int STALE_DAYS = 30;

  private final AccountQueryService accountQueryService;
  private final InvestmentQueryService investmentQueryService;
  private final EncryptedValueReader encryptedValueReader;
  private final Clock clock;

  public GoalProgressService(
      AccountQueryService accountQueryService,
      InvestmentQueryService investmentQueryService,
      EncryptedValueReader encryptedValueReader,
      Clock clock) {
    this.accountQueryService = accountQueryService;
    this.investmentQueryService = investmentQueryService;
    this.encryptedValueReader = encryptedValueReader;
    this.clock = clock;
  }

  /** Qualidade explícita do valor exibido; nunca confundir ausência com zero. */
  public enum Quality {
    AVAILABLE,
    STALE,
    FROZEN,
    UNAVAILABLE
  }

  public record Evaluation(
      BigDecimal currentValue,
      BigDecimal percentage,
      BigDecimal remaining,
      Quality quality,
      LocalDate referenceDate,
      boolean negativeBalance) {

    public boolean available() {
      return currentValue != null;
    }

    public static Evaluation unavailable() {
      return new Evaluation(null, null, null, Quality.UNAVAILABLE, null, false);
    }
  }

  /** Fontes do titular carregadas em lote para evitar uma consulta por meta na listagem. */
  public record SourceContext(
      Map<UUID, AccountView> accounts, Map<UUID, InvestmentHoldingView> holdings) {

    public static SourceContext empty() {
      return new SourceContext(Map.of(), Map.of());
    }
  }

  public SourceContext sourceContext(UUID userId) {
    Map<UUID, AccountView> accounts = new HashMap<>();
    for (AccountView account : accountQueryService.list(userId)) {
      accounts.put(account.id(), account);
    }
    Map<UUID, InvestmentHoldingView> holdings = new HashMap<>();
    for (InvestmentHoldingView holding : investmentQueryService.holdings(userId, "ALL", null)) {
      holdings.put(holding.id(), holding);
    }
    return new SourceContext(accounts, holdings);
  }

  public Evaluation evaluate(UUID userId, FinancialGoal goal, SourceContext context) {
    if (goal.isFrozen()) {
      return frozen(goal);
    }
    if (goal.getSourceType() == null) {
      return Evaluation.unavailable();
    }
    return switch (goal.getSourceType()) {
      case MANUAL -> manual(goal);
      case ACCOUNT -> account(goal, context);
      case INVESTMENT -> investment(goal, context);
    };
  }

  public Evaluation evaluate(UUID userId, FinancialGoal goal) {
    return evaluate(userId, goal, sourceContext(userId));
  }

  private Evaluation frozen(FinancialGoal goal) {
    if (goal.getFrozenAmountEnc() == null) {
      return Evaluation.unavailable();
    }
    Optional<BigDecimal> frozen =
        encryptedValueReader.tryReadMoney(
            goal.getUserId(), TABLE, FROZEN_AMOUNT_COLUMN, goal.getId(), goal.getFrozenAmountEnc());
    if (frozen.isEmpty()) {
      return Evaluation.unavailable();
    }
    BigDecimal current = nonNegative(frozen.get());
    BigDecimal target = targetAmount(goal);
    return new Evaluation(
        current,
        percentage(current, target),
        nonNegative(target.subtract(current)),
        Quality.FROZEN,
        goal.getFrozenAt(),
        false);
  }

  private Evaluation manual(FinancialGoal goal) {
    if (goal.getManualAmountEnc() == null) {
      return Evaluation.unavailable();
    }
    Optional<BigDecimal> amount =
        encryptedValueReader.tryReadMoney(
            goal.getUserId(), TABLE, MANUAL_AMOUNT_COLUMN, goal.getId(), goal.getManualAmountEnc());
    if (amount.isEmpty()) {
      return Evaluation.unavailable();
    }
    BigDecimal target = targetAmount(goal);
    BigDecimal current = nonNegative(amount.get());
    return new Evaluation(
        current,
        percentage(current, target),
        nonNegative(target.subtract(current)),
        Quality.AVAILABLE,
        null,
        amount.get().signum() < 0);
  }

  private Evaluation account(FinancialGoal goal, SourceContext context) {
    AccountView account = context.accounts().get(goal.getSourceId());
    if (account == null || !isEligibleAccount(account)) {
      return Evaluation.unavailable();
    }
    BigDecimal balance = parse(account.currentBalance());
    if (balance == null) {
      return Evaluation.unavailable();
    }
    LocalDate referenceDate = date(account.balanceReferenceAt());
    Quality quality =
        isStale(account.balanceFreshnessState(), referenceDate) ? Quality.STALE : Quality.AVAILABLE;
    return evaluation(goal, balance, quality, referenceDate);
  }

  private Evaluation investment(FinancialGoal goal, SourceContext context) {
    InvestmentHoldingView holding = context.holdings().get(goal.getSourceId());
    if (holding == null || !isEligibleHolding(holding)) {
      return Evaluation.unavailable();
    }
    BigDecimal balance = parse(holding.balance());
    if (balance == null) {
      return Evaluation.unavailable();
    }
    Quality quality = holding.stale() ? Quality.STALE : Quality.AVAILABLE;
    return evaluation(goal, balance, quality, holding.referenceDate());
  }

  private Evaluation evaluation(
      FinancialGoal goal, BigDecimal observed, Quality quality, LocalDate referenceDate) {
    BigDecimal target = targetAmount(goal);
    BigDecimal current = nonNegative(observed);
    return new Evaluation(
        current,
        percentage(current, target),
        nonNegative(target.subtract(current)),
        quality,
        referenceDate,
        observed.signum() < 0);
  }

  private static boolean isEligibleAccount(AccountView account) {
    return "ACTIVE".equals(account.status())
        && account.type() != null
        && BALANCE_ACCOUNT_TYPES.contains(account.type())
        && "BRL".equalsIgnoreCase(account.currency());
  }

  private static boolean isEligibleHolding(InvestmentHoldingView holding) {
    return "ACTIVE".equals(holding.status())
        && holding.unavailableAt() == null
        && "BRL".equalsIgnoreCase(holding.currency());
  }

  private boolean isStale(String freshnessState, LocalDate referenceDate) {
    if ("POSSIBLY_OUTDATED".equals(freshnessState)) {
      return true;
    }
    return referenceDate != null && referenceDate.isBefore(clock.today().minusDays(STALE_DAYS));
  }

  /**
   * Valida existência, titularidade e elegibilidade da fonte antes de associá-la.
   *
   * <p>Recurso de outro titular produz {@link NotFoundException}; fonte própria inelegível produz
   * erro de validação. Nenhuma mensagem contém nome ou valor.
   */
  public void validateSource(UUID userId, GoalSourceType sourceType, UUID sourceId) {
    if (sourceType == GoalSourceType.MANUAL) {
      if (sourceId != null) {
        throw new ValidationException(
            "sourceId", "Valor manual não aceita identificador de fonte.");
      }
      return;
    }
    if (sourceId == null) {
      throw new ValidationException("sourceId", "Informe a fonte da meta.");
    }
    if (sourceType == GoalSourceType.ACCOUNT) {
      AccountView account = accountQueryService.get(userId, sourceId);
      if (!isEligibleAccount(account) || blank(account.currentBalance())) {
        throw new ValidationException(
            "sourceId", "A conta precisa estar ativa, ser de saldo e usar BRL.");
      }
      return;
    }
    InvestmentHoldingView holding = investmentQueryService.holding(userId, sourceId);
    if (!isEligibleHolding(holding) || blank(holding.balance())) {
      throw new ValidationException(
          "sourceId", "A posição precisa estar ativa, disponível e usar BRL.");
    }
  }

  public BigDecimal targetAmount(FinancialGoal goal) {
    return decryptRequired(goal, "target_amount", goal.getTargetAmountEnc());
  }

  public BigDecimal manualAmount(FinancialGoal goal) {
    return decryptRequired(goal, MANUAL_AMOUNT_COLUMN, goal.getManualAmountEnc());
  }

  public String sourceLabel(FinancialGoal goal, SourceContext context) {
    if (goal.getSourceType() == null) {
      return "Fonte não informada";
    }
    return switch (goal.getSourceType()) {
      case MANUAL -> "Valor manual";
      case ACCOUNT -> {
        AccountView account = context.accounts().get(goal.getSourceId());
        if (account == null) {
          yield "Fonte indisponível";
        }
        if (!blank(account.alias())) {
          yield account.alias();
        }
        yield blank(account.institutionName()) ? "Conta" : account.institutionName();
      }
      case INVESTMENT -> {
        InvestmentHoldingView holding = context.holdings().get(goal.getSourceId());
        if (holding == null) {
          yield "Fonte indisponível";
        }
        String name = blank(holding.name()) ? "Investimento" : holding.name();
        yield blank(holding.code()) ? name : name + " (" + holding.code() + ")";
      }
    };
  }

  public GoalStatus effectiveStatus(FinancialGoal goal, Evaluation evaluation, BigDecimal target) {
    if (goal.getStatus() == GoalStatus.PAUSED) {
      return GoalStatus.PAUSED;
    }
    if (goal.getStatus() == GoalStatus.ARCHIVED) {
      return GoalStatus.ARCHIVED;
    }
    if (goal.getChangedAt() != null) {
      return GoalStatus.CHANGED;
    }
    if (evaluation.available() && evaluation.currentValue().compareTo(target) >= 0) {
      return GoalStatus.ACHIEVED;
    }
    if (goal.getTargetDate() != null && goal.getTargetDate().isBefore(clock.today())) {
      return GoalStatus.OVERDUE;
    }
    return GoalStatus.ACTIVE;
  }

  /**
   * Parcela mensal do que falta, contando meses civis inclusivos até o prazo.
   *
   * <p>É nula sem prazo vigente, para meta congelada, para progresso indisponível e para prazo
   * vencido. Meta já atingida com prazo vigente devolve zero.
   */
  public BigDecimal monthlyAmount(
      Evaluation evaluation, BigDecimal target, LocalDate targetDate, GoalStatus status) {
    if (status == GoalStatus.PAUSED
        || status == GoalStatus.ARCHIVED
        || targetDate == null
        || !evaluation.available()) {
      return null;
    }
    LocalDate today = clock.today();
    if (targetDate.isBefore(today)) {
      return null;
    }
    BigDecimal remaining = nonNegative(target.subtract(evaluation.currentValue()));
    if (remaining.signum() == 0) {
      return Money.scaled(BigDecimal.ZERO);
    }
    long months = ChronoUnit.MONTHS.between(YearMonth.from(today), YearMonth.from(targetDate)) + 1;
    if (months <= 0) {
      return null;
    }
    return Money.scaled(remaining.divide(BigDecimal.valueOf(months), 2, RoundingMode.CEILING));
  }

  private BigDecimal decryptRequired(FinancialGoal goal, String column, byte[] ciphertext) {
    if (ciphertext == null) {
      throw new NotFoundException();
    }
    String value =
        encryptedValueReader.read(goal.getUserId(), TABLE, column, goal.getId(), ciphertext);
    if (blank(value)) {
      throw new NotFoundException();
    }
    return Money.scaled(new BigDecimal(value));
  }

  private LocalDate date(Instant instant) {
    return instant == null ? null : LocalDate.ofInstant(instant, clock.zone());
  }

  private static BigDecimal parse(String value) {
    if (blank(value)) {
      return null;
    }
    try {
      return new BigDecimal(value.trim());
    } catch (NumberFormatException invalid) {
      return null;
    }
  }

  private static boolean blank(String value) {
    return value == null || value.isBlank();
  }

  private static BigDecimal percentage(BigDecimal current, BigDecimal target) {
    if (target == null || target.signum() <= 0) {
      return Money.scaled(BigDecimal.ZERO);
    }
    return current
        .multiply(HUNDRED)
        .divide(target, 2, RoundingMode.HALF_EVEN)
        .max(BigDecimal.ZERO)
        .min(HUNDRED);
  }

  static BigDecimal nonNegative(BigDecimal value) {
    return value.signum() < 0 ? Money.scaled(BigDecimal.ZERO) : Money.scaled(value);
  }

  static String format(BigDecimal value) {
    return value == null ? null : Money.plain(value);
  }
}

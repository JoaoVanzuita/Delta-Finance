package com.deltafinance.invoices.application;

import com.deltafinance.accounts.domain.CardProfile;
import com.deltafinance.accounts.domain.CardProfileRepository;
import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.time.BankingCalendar;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.domain.Transaction;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.UnaryOperator;
import org.springframework.stereotype.Service;

/**
 * Cálculo do ciclo local do cartão.
 *
 * <p>O fechamento ocorre no dia configurado. O vencimento usa o mesmo mês quando o dia configurado
 * ainda não passou do fechamento; caso contrário, cai no mês seguinte. Sem {@code card_profile}, o
 * cartão não possui ciclo e as transações ficam não alocadas.
 */
@Service
public class CardCycleService {

  public record CardCycle(
      LocalDate cycleStart, LocalDate cycleEnd, LocalDate closingDate, LocalDate dueDate) {}

  private final CardProfileRepository cardProfileRepository;
  private final FinancialAccountRepository accountRepository;
  private final Clock clock;

  public CardCycleService(
      CardProfileRepository cardProfileRepository,
      FinancialAccountRepository accountRepository,
      Clock clock) {
    this.cardProfileRepository = cardProfileRepository;
    this.accountRepository = accountRepository;
    this.clock = clock;
  }

  public Optional<CardProfile> profileFor(UUID userId, UUID cardAccountId) {
    return cardProfileRepository
        .findByAccountIdAndUserId(cardAccountId, userId)
        .filter(CardProfile::hasCycle);
  }

  public Optional<CardCycle> cycleFor(UUID userId, UUID cardAccountId, LocalDate date) {
    return profileFor(userId, cardAccountId).map(profile -> cycleFor(profile, date));
  }

  /**
   * Vencimento previsto por data de compra para cada cartão com ciclo (ADR-0016).
   *
   * <p>Cartões sem ciclo ficam fora do mapa. Carrega cada perfil uma vez para que a leitura de
   * relatórios não consulte o perfil por lançamento.
   */
  public Map<UUID, UnaryOperator<LocalDate>> dueDatePredictors(
      UUID userId, Collection<UUID> cardAccountIds) {
    Map<UUID, UnaryOperator<LocalDate>> result = new HashMap<>();
    for (UUID cardAccountId : cardAccountIds) {
      profileFor(userId, cardAccountId)
          .ifPresent(
              profile -> result.put(cardAccountId, date -> cycleFor(profile, date).dueDate()));
    }
    return result;
  }

  public CardCycle cycleFor(CardProfile profile, LocalDate date) {
    if (!profile.hasCycle()) {
      throw new IllegalArgumentException("Perfil de cartão sem ciclo não gera fatura.");
    }
    // O mês nominal do ciclo: um fechamento adiado pode cair já no mês seguinte.
    YearMonth month = YearMonth.from(date);
    if (!date.isAfter(closingDate(month.minusMonths(1), profile))) {
      month = month.minusMonths(1);
    } else if (date.isAfter(closingDate(month, profile))) {
      month = month.plusMonths(1);
    }
    LocalDate start = closingDate(month.minusMonths(1), profile).plusDays(1);
    LocalDate end = closingDate(month, profile);
    LocalDate due =
        dueDate(
            YearMonth.from(end).equals(month) ? end : nominalClosingDate(month, profile), profile);
    return new CardCycle(start, end, end, due);
  }

  /**
   * Ciclo cuja fatura fecha no mês informado.
   *
   * <p>Usado quando o provedor informa o mês da fatura em {@code billForecastDate}: compras usam o
   * próprio mês e pagamentos usam o mês anterior, pois o Pluggy informa o ciclo em que o pagamento
   * foi lançado.
   */
  public CardCycle cycleForBillMonth(CardProfile profile, YearMonth month) {
    return cycleFor(profile, closingDate(month, profile));
  }

  public CardCycle nextCycle(CardProfile profile, CardCycle current) {
    return cycleFor(profile, current.cycleEnd().plusDays(1));
  }

  /** Cartões sem ciclo configurado ainda podem ser consultados; não geram faturas. */
  public boolean hasCycle(UUID userId, UUID cardAccountId) {
    return profileFor(userId, cardAccountId).isPresent();
  }

  /**
   * A moeda efetiva do lançamento precisa ser a do cartão para compor o ciclo.
   *
   * <p>Uma compra internacional sem conversão explícita mantém a moeda de origem; somá-la ao total
   * local acrescentaria um valor nominal em outra moeda. O lançamento permanece consultável na
   * moeda original e não gera item nem pagamento na fatura.
   */
  public boolean currencyMatchesCard(Transaction transaction) {
    return accountRepository
        .findByIdAndUserId(transaction.getAccountId(), transaction.getUserId())
        .map(account -> account.getCurrency().equalsIgnoreCase(transaction.getCurrency()))
        .orElse(false);
  }

  public FinancialAccount requireCard(UUID userId, UUID cardAccountId) {
    FinancialAccount account =
        accountRepository
            .findByIdAndUserId(cardAccountId, userId)
            .orElseThrow(NotFoundException::new);
    if (account.getType() != com.deltafinance.accounts.domain.AccountType.CREDIT) {
      throw new com.deltafinance.shared.errors.ValidationException(
          "accountId", "A conta informada não é um cartão de crédito.");
    }
    return account;
  }

  public LocalDate today() {
    return clock.today();
  }

  private static LocalDate nominalClosingDate(YearMonth month, CardProfile profile) {
    int day = Math.min(requireDay(profile.getClosingDay()), month.lengthOfMonth());
    return month.atDay(day);
  }

  private static LocalDate closingDate(YearMonth month, CardProfile profile) {
    LocalDate nominal = nominalClosingDate(month, profile);
    return profile.isClosingShiftsToBusinessDay()
        ? BankingCalendar.nextBusinessDay(nominal)
        : nominal;
  }

  private static LocalDate dueDate(LocalDate closingDate, CardProfile profile) {
    YearMonth closingMonth = YearMonth.from(closingDate);
    int dueDay = requireDay(profile.getDueDay());
    int sameMonthDay = Math.min(dueDay, closingMonth.lengthOfMonth());
    LocalDate sameMonth = closingMonth.atDay(sameMonthDay);
    if (!sameMonth.isBefore(closingDate)) {
      return sameMonth;
    }
    YearMonth nextMonth = closingMonth.plusMonths(1);
    return nextMonth.atDay(Math.min(dueDay, nextMonth.lengthOfMonth()));
  }

  private static int requireDay(Integer day) {
    if (day == null) {
      throw new IllegalArgumentException("Perfil de cartão sem ciclo não gera fatura.");
    }
    return day;
  }
}

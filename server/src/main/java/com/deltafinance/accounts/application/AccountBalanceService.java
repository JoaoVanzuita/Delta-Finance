package com.deltafinance.accounts.application;

import com.deltafinance.accounts.domain.AccountOrigin;
import com.deltafinance.accounts.domain.FinancialAccount;
import com.deltafinance.accounts.domain.FinancialAccountRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Saldo efetivo de contas manuais.
 *
 * <p>O valor informado pelo usuário é um saldo de <em>referência</em> em uma data. Para contas
 * manuais, o saldo atual é esse valor ajustado por tudo o que movimentou a conta após a referência:
 *
 * <ul>
 *   <li>lançamentos {@code POSTED}/{@code RECONCILED} da própria conta, com valor efetivo já
 *       assinado (receitas positivas, despesas negativas, as duas pernas de transferências e
 *       ajustes com sinal);
 *   <li>pagamentos de fatura confirmados que saíram da conta e não têm transação de origem, para
 *       não contar duas vezes o mesmo débito.
 * </ul>
 *
 * <p>Contas importadas preservam o saldo do provedor, que já representa o valor atual. Contas
 * manuais desativadas continuam com o saldo histórico calculado normalmente.
 *
 * <p>A leitura dos movimentos da própria conta é feita por JDBC. Os pagamentos manuais e a prova do
 * vínculo bancário vêm de uma porta de aplicação do módulo de faturas, preservando a direção {@code
 * faturas → contas} e evitando que contas consulte tabelas de outros módulos.
 */
@Service
public class AccountBalanceService {

  private static final String TRANSACTION_TABLE = "transaction";

  private final JdbcTemplate jdbcTemplate;
  private final EncryptedValueReader encryptedValueReader;
  private final FinancialAccountRepository accountRepository;
  private final ManualInvoicePaymentDebitPort manualPaymentDebitPort;
  private final Clock clock;

  public AccountBalanceService(
      JdbcTemplate jdbcTemplate,
      EncryptedValueReader encryptedValueReader,
      FinancialAccountRepository accountRepository,
      ManualInvoicePaymentDebitPort manualPaymentDebitPort,
      Clock clock) {
    this.jdbcTemplate = jdbcTemplate;
    this.encryptedValueReader = encryptedValueReader;
    this.accountRepository = accountRepository;
    this.manualPaymentDebitPort = manualPaymentDebitPort;
    this.clock = clock;
  }

  /**
   * Caixa efetivo da conta no período inclusivo.
   *
   * <p>Soma os movimentos efetivados com sinal e, apenas quando ainda não há transação de origem,
   * os pagamentos de fatura confirmados que saíram da conta. Pendências não entram. O resultado não
   * é receita/despesa de competência: é entrada, saída e variação de caixa na moeda da conta.
   */
  public AccountCashSummaryView cashSummary(
      UUID userId, UUID accountId, LocalDate from, LocalDate to) {
    if (from == null || to == null || from.isAfter(to)) {
      throw new ValidationException("period", "Informe um período com início anterior ao fim.");
    }
    FinancialAccount account =
        accountRepository.findByIdAndUserId(accountId, userId).orElseThrow(NotFoundException::new);
    BigDecimal net = BigDecimal.ZERO;
    BigDecimal inflows = BigDecimal.ZERO;
    BigDecimal outflows = BigDecimal.ZERO;
    for (BigDecimal amount : amounts(userId, accountId, account.getCurrency(), from, to)) {
      net = net.add(amount);
      if (amount.signum() >= 0) {
        inflows = inflows.add(amount);
      } else {
        outflows = outflows.add(amount.abs());
      }
    }

    Money money = new Money(net, account.getCurrency());
    return new AccountCashSummaryView(
        from,
        to,
        account.getCurrency(),
        Money.plain(inflows),
        Money.plain(outflows),
        money.toPlainString(),
        account.getOrigin() == AccountOrigin.MANUAL ? "COMPLETE" : "DERIVED");
  }

  private List<BigDecimal> amounts(
      UUID userId, UUID accountId, String currency, LocalDate from, LocalDate to) {
    java.util.ArrayList<BigDecimal> amounts = new java.util.ArrayList<>();
    String transactionSql =
        "select id, amount_effective_enc from transaction"
            + " where user_id = ? and account_id = ? and currency = ?"
            + " and status in ('POSTED', 'RECONCILED')"
            + " and posted_on >= ? and posted_on <= ?";
    for (TransactionAmount row :
        jdbcTemplate.query(
            transactionSql,
            (rs, rowNum) ->
                new TransactionAmount(
                    rs.getObject("id", UUID.class), rs.getBytes("amount_effective_enc")),
            userId,
            accountId,
            currency,
            from,
            to)) {
      amounts.add(decrypt(userId, TRANSACTION_TABLE, "amount_effective", row));
    }
    for (BigDecimal debit : manualPaymentDebits(userId, accountId, from, to)) {
      amounts.add(debit.negate());
    }
    return amounts;
  }

  /**
   * Devolve o saldo atual para exibição, mantendo o saldo de referência intacto para edição.
   *
   * <p>O filtro de data usa o dia local da referência e inclui lançamentos do mesmo dia, porque a
   * transação guarda apenas a data e não o instante em que ocorreu.
   */
  public String effectiveBalance(FinancialAccount account, String referenceBalance) {
    if (account.getOrigin() != AccountOrigin.MANUAL
        || referenceBalance == null
        || referenceBalance.isBlank()) {
      return referenceBalance;
    }

    BigDecimal balance = new BigDecimal(referenceBalance);
    LocalDate referenceDate =
        account.getBalanceReferenceAt() == null
            ? null
            : LocalDate.ofInstant(account.getBalanceReferenceAt(), clock.zone());
    UUID userId = account.getUserId();
    UUID accountId = account.getId();

    String transactionSql =
        "select id, amount_effective_enc from transaction"
            + " where user_id = ? and account_id = ? and currency = ?"
            + " and status in ('POSTED', 'RECONCILED')"
            + (referenceDate == null ? "" : " and posted_on >= ?");
    List<Object> transactionArgs =
        referenceDate == null
            ? List.of(userId, accountId, account.getCurrency())
            : List.of(userId, accountId, account.getCurrency(), referenceDate);
    for (TransactionAmount row :
        jdbcTemplate.query(
            transactionSql,
            (rs, rowNum) ->
                new TransactionAmount(
                    rs.getObject("id", UUID.class), rs.getBytes("amount_effective_enc")),
            transactionArgs.toArray())) {
      balance = balance.add(decrypt(userId, TRANSACTION_TABLE, "amount_effective", row));
    }

    for (BigDecimal debit : manualPaymentDebits(userId, accountId, referenceDate, null)) {
      balance = balance.subtract(debit);
    }

    return new Money(balance, account.getCurrency()).toPlainString();
  }

  /**
   * Débitos de pagamentos manuais ainda não representados por uma transação na conta.
   *
   * <p>O vínculo e a correspondência pertencem aos módulos de faturas e reconciliação; a leitura
   * acontece pela porta explícita, sem SQL entre tabelas de outros domínios.
   */
  private List<BigDecimal> manualPaymentDebits(
      UUID userId, UUID accountId, LocalDate from, LocalDate to) {
    return manualPaymentDebitPort.unrepresentedDebits(userId, accountId, from, to);
  }

  private BigDecimal decrypt(UUID userId, String table, String column, TransactionAmount amount) {
    // Saldo não pode mascarar ciphertext corrompido: a falha deve aparecer, não virar zero.
    return encryptedValueReader.readMoney(userId, table, column, amount.id(), amount.ciphertext());
  }

  private record TransactionAmount(UUID id, byte[] ciphertext) {}
}

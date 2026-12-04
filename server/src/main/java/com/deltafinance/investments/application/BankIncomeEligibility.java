package com.deltafinance.investments.application;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.transactions.application.TransactionView;
import java.math.BigDecimal;
import java.util.UUID;

/** Quais lançamentos de conta contam como provento de investimento (FR-001). */
public final class BankIncomeEligibility {

  private BankIncomeEligibility() {}

  /** Conta de investimento em BRL; cartão nunca. */
  public static boolean isEligibleAccount(AccountView account) {
    return account.investmentAccount()
        && "BRL".equalsIgnoreCase(account.currency())
        && !"CREDIT".equals(account.type());
  }

  /** Crédito efetivado, em BRL, na categoria de rendimentos e sem conciliação interna. */
  public static boolean isEligible(
      AccountView account, TransactionView transaction, UUID incomeCategoryId) {
    return isEligibleAccount(account)
        && "CREDIT".equals(transaction.type())
        && ("POSTED".equals(transaction.status()) || "RECONCILED".equals(transaction.status()))
        && incomeCategoryId != null
        && incomeCategoryId.equals(transaction.categoryId())
        && !"MATCHED".equals(transaction.reconciliationState())
        && "BRL".equalsIgnoreCase(transaction.currency())
        && positive(transaction.amount());
  }

  private static boolean positive(String amount) {
    return amount != null && !amount.isBlank() && new BigDecimal(amount).signum() > 0;
  }
}

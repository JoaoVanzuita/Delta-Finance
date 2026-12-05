package com.deltafinance.unit.investments;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.investments.application.BankIncomeEligibility;
import com.deltafinance.transactions.application.TransactionView;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class BankIncomeEligibilityTest {

  private static final UUID ACCOUNT = UUID.randomUUID();
  private static final UUID INCOME = UUID.randomUUID();

  @ParameterizedTest
  @CsvSource({"POSTED", "RECONCILED"})
  void aceitaCreditoDeRendimentosEmContaDeInvestimento(String status) {
    assertThat(
            BankIncomeEligibility.isEligible(
                account(true, "BANK", "BRL"),
                transaction("CREDIT", status, INCOME, "NONE", "BRL", "10.00"),
                INCOME))
        .isTrue();
  }

  @ParameterizedTest
  @CsvSource({
    // conta marcada, tipo da conta, moeda da conta
    "false, BANK, BRL",
    "true, CREDIT, BRL",
    "true, BANK, USD"
  })
  void recusaContaInelegivel(boolean marked, String type, String currency) {
    assertThat(
            BankIncomeEligibility.isEligible(
                account(marked, type, currency),
                transaction("CREDIT", "POSTED", INCOME, "NONE", "BRL", "10.00"),
                INCOME))
        .isFalse();
  }

  @ParameterizedTest
  @CsvSource({
    "CREDIT, PENDING, NONE, BRL, 10.00",
    "CREDIT, SOURCE_REMOVED, NONE, BRL, 10.00",
    "REFUND, POSTED, NONE, BRL, 10.00",
    "CHARGEBACK, POSTED, NONE, BRL, 10.00",
    "TRANSFER, POSTED, NONE, BRL, 10.00",
    "DEBIT, POSTED, NONE, BRL, 10.00",
    "CREDIT, POSTED, MATCHED, BRL, 10.00",
    "CREDIT, POSTED, NONE, USD, 10.00",
    "CREDIT, POSTED, NONE, BRL, 0.00",
    "CREDIT, POSTED, NONE, BRL, -1.00"
  })
  void recusaTransacaoInelegivel(
      String type, String status, String reconciliation, String currency, String amount) {
    assertThat(
            BankIncomeEligibility.isEligible(
                account(true, "BANK", "BRL"),
                transaction(type, status, INCOME, reconciliation, currency, amount),
                INCOME))
        .isFalse();
  }

  @Test
  void recusaOutraCategoriaESemCategoria() {
    AccountView account = account(true, "BANK", "BRL");
    for (UUID category : new UUID[] {UUID.randomUUID(), null}) {
      assertThat(
              BankIncomeEligibility.isEligible(
                  account,
                  transaction("CREDIT", "POSTED", category, "NONE", "BRL", "10.00"),
                  INCOME))
          .isFalse();
    }
  }

  private static AccountView account(boolean investment, String type, String currency) {
    return new AccountView(
        ACCOUNT,
        type,
        null,
        "PROVIDER",
        null,
        "Conta",
        null,
        false,
        investment,
        false,
        null,
        null,
        null,
        currency,
        null,
        null,
        null,
        "ACTIVE",
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null);
  }

  private static TransactionView transaction(
      String type,
      String status,
      UUID category,
      String reconciliation,
      String currency,
      String amount) {
    return new TransactionView(
        UUID.randomUUID(),
        ACCOUNT,
        category,
        null,
        "PROVIDER",
        type,
        status,
        LocalDate.parse("2026-11-16"),
        amount,
        currency,
        "Rendimento",
        List.of(),
        reconciliation,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null);
  }
}

package com.deltafinance.invoices.application;

import com.deltafinance.accounts.domain.CardProfileRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * O que um cartão consegue receber e cobrar, para reconhecer dados que o provedor não poderia ter.
 *
 * <p>O que se paga num cartão sai do que se devia (no máximo o limite) mais o que se comprou no
 * período. A folga de duas vezes cobre crédito acumulado e dados incompletos; exigir várias linhas
 * evita julgar um pagamento isolado, por maior que seja. Sem limite conhecido, nada é descartado.
 */
@Component
class ProviderPaymentPlausibility {

  private static final int MIN_PAYMENTS = 3;
  private static final BigDecimal MARGIN = BigDecimal.valueOf(2);

  private final CardProfileRepository cardProfileRepository;
  private final EncryptedValueReader encryptedValueReader;

  ProviderPaymentPlausibility(
      CardProfileRepository cardProfileRepository, EncryptedValueReader encryptedValueReader) {
    this.cardProfileRepository = cardProfileRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  Optional<BigDecimal> creditLimit(UUID userId, UUID cardAccountId) {
    return cardProfileRepository
        .findByAccountIdAndUserId(cardAccountId, userId)
        .filter(profile -> profile.getCreditLimitEnc() != null)
        .map(
            profile ->
                encryptedValueReader.readMoney(
                    userId,
                    "card_profile",
                    "credit_limit",
                    profile.getId(),
                    profile.getCreditLimitEnc()))
        .filter(limit -> limit.signum() > 0);
  }

  static boolean impossiblePayments(
      int count, BigDecimal sum, BigDecimal creditLimit, BigDecimal charged) {
    return count >= MIN_PAYMENTS
        && sum.compareTo(creditLimit.add(charged.max(BigDecimal.ZERO)).multiply(MARGIN)) > 0;
  }
}

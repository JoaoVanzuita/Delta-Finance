package com.deltafinance.invoices.application;

import com.deltafinance.reconciliation.domain.InternalMatchKind;
import com.deltafinance.reconciliation.domain.InternalMatchRepository;
import com.deltafinance.reconciliation.domain.InternalMatchStatus;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Um pagamento de cartão vindo do provedor só quita fatura quando há prova do débito (par
 * confirmado) ou quando permanece pendente além do prazo de efetivação.
 */
@Component
public class CardPaymentEligibility {

  static final int PENDING_PAYMENT_GRACE_DAYS = 5;

  private final InternalMatchRepository matchRepository;
  private final Clock clock;

  CardPaymentEligibility(InternalMatchRepository matchRepository, Clock clock) {
    this.matchRepository = matchRepository;
    this.clock = clock;
  }

  public boolean isEligible(UUID userId, Transaction cardPayment) {
    if (cardPayment.getStatus() == TransactionStatus.PENDING
        && cardPayment
            .getPostedOn()
            .isBefore(clock.today().minusDays(PENDING_PAYMENT_GRACE_DAYS))) {
      return true;
    }
    return confirmedDebit(userId, cardPayment).isPresent();
  }

  Optional<UUID> confirmedDebit(UUID userId, Transaction cardPayment) {
    return matchRepository
        .findByUserIdAndStatusAndLegIn(
            userId, InternalMatchStatus.CONFIRMED, List.of(cardPayment.getId()))
        .stream()
        .filter(
            match ->
                match.getKind() == InternalMatchKind.CARD_PAYMENT
                    && cardPayment.getId().equals(match.getCreditTransactionId()))
        .map(match -> match.getDebitTransactionId())
        .findFirst();
  }
}

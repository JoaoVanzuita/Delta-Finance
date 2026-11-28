package com.deltafinance.connections.application;

import com.deltafinance.accounts.application.CardBillImportQualityPort;
import com.deltafinance.accounts.application.CardBillImportQualityView;
import com.deltafinance.connections.domain.CardBillReadStatus;
import com.deltafinance.connections.domain.CardBillReadStatusRepository;
import com.deltafinance.connections.domain.ProductImportStatus;
import com.deltafinance.shared.time.Clock;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Traduz a leitura de Bills por cartão para a visão da conta. */
@Component
public class CardBillImportQualityAdapter implements CardBillImportQualityPort {

  private static final String BILL_READ_FAILED = "BILL_READ_FAILED";

  private final CardBillReadStatusRepository repository;
  private final Clock clock;

  public CardBillImportQualityAdapter(CardBillReadStatusRepository repository, Clock clock) {
    this.repository = repository;
    this.clock = clock;
  }

  @Override
  public Map<UUID, CardBillImportQualityView> byAccount(UUID userId, Set<UUID> accountIds) {
    Map<UUID, CardBillImportQualityView> result = new LinkedHashMap<>();
    if (accountIds == null || accountIds.isEmpty()) {
      return result;
    }
    for (CardBillReadStatus row : repository.findByUserIdAndAccountIdIn(userId, accountIds)) {
      result.put(
          row.getAccountId(),
          new CardBillImportQualityView(
              row.getImportStatus() == null ? null : row.getImportStatus().name(),
              row.getImportErrorCode()));
    }
    return result;
  }

  @Override
  public void record(UUID userId, UUID connectionId, UUID accountId, boolean failed) {
    CardBillReadStatus row =
        repository
            .findByUserIdAndAccountId(userId, accountId)
            .orElseGet(
                () ->
                    new CardBillReadStatus(
                        userId, connectionId, accountId, ProductImportStatus.UNKNOWN));
    row.observe(
        connectionId,
        failed ? ProductImportStatus.PARTIAL : ProductImportStatus.IMPORTED,
        failed ? BILL_READ_FAILED : null,
        clock.now());
    repository.save(row);
  }
}

package com.deltafinance.wealth.application;

import com.deltafinance.investments.application.InvestmentReturnSnapshotReader;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.wealth.domain.WealthSnapshot;
import com.deltafinance.wealth.domain.WealthSnapshotItem;
import com.deltafinance.wealth.domain.WealthSnapshotItemRepository;
import com.deltafinance.wealth.domain.WealthSnapshotRepository;
import com.deltafinance.wealth.domain.WealthSourceType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Implementação da leitura de fechamentos para o rendimento.
 *
 * <p>Uma única consulta busca os snapshots do intervalo e outra busca todos os itens desses
 * snapshots. Posições excluídas continuam visíveis para que a ausência de valor não se confunda com
 * encerramento ou zero.
 */
@Service
public class InvestmentReturnSnapshotAdapter implements InvestmentReturnSnapshotReader {

  private final WealthSnapshotRepository snapshotRepository;
  private final WealthSnapshotItemRepository itemRepository;
  private final EncryptedValueReader encryptedValueReader;

  public InvestmentReturnSnapshotAdapter(
      WealthSnapshotRepository snapshotRepository,
      WealthSnapshotItemRepository itemRepository,
      EncryptedValueReader encryptedValueReader) {
    this.snapshotRepository = snapshotRepository;
    this.itemRepository = itemRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  @Override
  public List<Observation> observations(UUID userId, LocalDate from, LocalDate to) {
    List<WealthSnapshot> snapshots =
        snapshotRepository.findByUserIdAndReferenceDateBetweenOrderByReferenceDateDesc(
            userId, from, to);
    if (snapshots.isEmpty()) {
      return List.of();
    }
    List<UUID> ids = snapshots.stream().map(WealthSnapshot::getId).toList();
    Map<UUID, List<WealthSnapshotItem>> grouped = new HashMap<>();
    for (WealthSnapshotItem item : itemRepository.findByUserIdAndSnapshotIdIn(userId, ids)) {
      if (item.getSourceType() == WealthSourceType.INVESTMENT) {
        grouped.computeIfAbsent(item.getSnapshotId(), ignored -> new ArrayList<>()).add(item);
      }
    }
    List<Observation> observations = new ArrayList<>(snapshots.size());
    for (WealthSnapshot snapshot : snapshots) {
      observations.add(observation(userId, snapshot, grouped.get(snapshot.getId())));
    }
    observations.sort((left, right) -> left.referenceDate().compareTo(right.referenceDate()));
    return observations;
  }

  private Observation observation(
      UUID userId, WealthSnapshot snapshot, List<WealthSnapshotItem> items) {
    List<Position> positions = new ArrayList<>();
    if (items != null) {
      for (WealthSnapshotItem item : items) {
        positions.add(
            new Position(
                item.getSourceId(),
                decrypt(userId, item, "description", item.getDescriptionEnc()),
                null,
                item.getAssetClass(),
                item.getCurrency(),
                decimal(decrypt(userId, item, "value", item.getValueEnc())),
                item.isIncluded(),
                item.isStale(),
                item.getExclusionReason()));
      }
    }
    return new Observation(
        snapshot.getReferenceDate(), snapshot.getCompleteness().name(), positions);
  }

  private String decrypt(UUID userId, WealthSnapshotItem item, String column, byte[] payload) {
    return encryptedValueReader
        .tryRead(userId, WealthSnapshotService.ITEM_TABLE, column, item.getId(), payload)
        .orElse(null);
  }

  private static BigDecimal decimal(String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    try {
      return new BigDecimal(value);
    } catch (NumberFormatException exception) {
      return null;
    }
  }
}

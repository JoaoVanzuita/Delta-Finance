package com.deltafinance.transactions.application;

import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.pagination.CursorPage;
import com.deltafinance.shared.pagination.PageRequest;
import com.deltafinance.transactions.domain.CategorizationRuleRepository;
import com.deltafinance.transactions.domain.TransactionCorrection;
import com.deltafinance.transactions.domain.TransactionCorrectionRepository;
import com.deltafinance.transactions.domain.TransactionRepository;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Histórico auditável de categoria, paginado do mais recente para o mais antigo. */
@Service
public class CategoryHistoryService {

  private final TransactionRepository transactionRepository;
  private final TransactionCorrectionRepository correctionRepository;
  private final CategoryRepository categoryRepository;
  private final CategorizationRuleRepository ruleRepository;
  private final EncryptedValueReader encryptedValueReader;

  public CategoryHistoryService(
      TransactionRepository transactionRepository,
      TransactionCorrectionRepository correctionRepository,
      CategoryRepository categoryRepository,
      CategorizationRuleRepository ruleRepository,
      EncryptedValueReader encryptedValueReader) {
    this.transactionRepository = transactionRepository;
    this.correctionRepository = correctionRepository;
    this.categoryRepository = categoryRepository;
    this.ruleRepository = ruleRepository;
    this.encryptedValueReader = encryptedValueReader;
  }

  public CursorPage<CategoryHistoryView> history(
      UUID userId, UUID transactionId, PageRequest pageRequest) {
    transactionRepository
        .findByIdAndUserId(transactionId, userId)
        .orElseThrow(NotFoundException::new);
    Cursor cursor = decode(pageRequest.cursor());
    List<TransactionCorrection> rows =
        cursor == null
            ? correctionRepository.findCategoryHistory(
                userId,
                transactionId,
                org.springframework.data.domain.PageRequest.of(0, pageRequest.limit() + 1))
            : correctionRepository.findCategoryHistoryAfter(
                userId,
                transactionId,
                cursor.changedAt(),
                cursor.id(),
                org.springframework.data.domain.PageRequest.of(0, pageRequest.limit() + 1));
    boolean hasMore = rows.size() > pageRequest.limit();
    List<TransactionCorrection> page = hasMore ? rows.subList(0, pageRequest.limit()) : rows;

    java.util.Set<UUID> categoryIds = new java.util.HashSet<>();
    java.util.Set<UUID> ruleIds = new java.util.HashSet<>();
    for (TransactionCorrection correction : page) {
      if (correction.getOldCategoryId() != null) {
        categoryIds.add(correction.getOldCategoryId());
      }
      if (correction.getNewCategoryId() != null) {
        categoryIds.add(correction.getNewCategoryId());
      }
      if (correction.getCategoryRuleId() != null) {
        ruleIds.add(correction.getCategoryRuleId());
      }
    }
    Map<UUID, String> names = new HashMap<>();
    if (!categoryIds.isEmpty()) {
      for (Category category : categoryRepository.findByUserIdAndIdIn(userId, categoryIds)) {
        names.put(category.getId(), decrypt(userId, category));
      }
    }
    Map<UUID, String> ruleNames = new HashMap<>();
    if (!ruleIds.isEmpty()) {
      for (com.deltafinance.transactions.domain.CategorizationRule rule :
          ruleRepository.findByUserIdAndIdIn(userId, ruleIds)) {
        encryptedValueReader
            .tryRead(userId, "categorization_rule", "name", rule.getId(), rule.getNameEnc())
            .ifPresent(name -> ruleNames.put(rule.getId(), name));
      }
    }

    List<CategoryHistoryView> items =
        page.stream()
            .map(
                correction -> {
                  String ruleName =
                      correction.getCategoryRuleId() == null
                          ? null
                          : ruleNames.get(correction.getCategoryRuleId());
                  String reason =
                      correction.getReasonEnc() == null
                          ? null
                          : encryptedValueReader
                              .tryRead(
                                  userId,
                                  "transaction_correction",
                                  "reason",
                                  correction.getId(),
                                  correction.getReasonEnc())
                              .orElse(null);
                  return new CategoryHistoryView(
                      correction.getId(),
                      correction.getChangedAt(),
                      correction.getOrigin() == null ? null : correction.getOrigin().name(),
                      correction.getOldCategoryId(),
                      names.get(correction.getOldCategoryId()),
                      correction.getNewCategoryId(),
                      names.get(correction.getNewCategoryId()),
                      correction.getCategorySourceBefore() == null
                          ? null
                          : correction.getCategorySourceBefore().name(),
                      correction.getCategorySourceAfter() == null
                          ? null
                          : correction.getCategorySourceAfter().name(),
                      correction.getCategoryRuleId(),
                      ruleName,
                      correction.getCategorizationBatchId(),
                      reason);
                })
            .toList();

    String nextCursor =
        hasMore && !page.isEmpty()
            ? encode(page.getLast().getChangedAt(), page.getLast().getId())
            : null;
    return hasMore ? CursorPage.of(items, nextCursor) : CursorPage.last(items);
  }

  private String decrypt(UUID userId, Category category) {
    return encryptedValueReader
        .tryRead(userId, "category", "name", category.getId(), category.getNameEnc())
        .orElse(null);
  }

  private static String encode(Instant changedAt, UUID id) {
    String raw = changedAt + "|" + id;
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(raw.getBytes(StandardCharsets.UTF_8));
  }

  private static Cursor decode(String cursor) {
    if (cursor == null || cursor.isBlank()) {
      return null;
    }
    try {
      String raw = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
      int separator = raw.indexOf('|');
      if (separator <= 0) {
        throw new IllegalArgumentException("cursor sem separador");
      }
      return new Cursor(
          Instant.parse(raw.substring(0, separator)),
          UUID.fromString(raw.substring(separator + 1)));
    } catch (RuntimeException exception) {
      throw new ValidationException("cursor", "Cursor inválido.");
    }
  }

  private record Cursor(Instant changedAt, UUID id) {}
}

package com.deltafinance.budgets.application;

import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.reporting.application.AnalysisDateSource;
import com.deltafinance.reporting.application.SpendingCategories;
import com.deltafinance.reporting.application.SpendingExclusion;
import com.deltafinance.reporting.application.SpendingLine;
import com.deltafinance.reporting.application.SpendingProjection;
import com.deltafinance.reporting.application.SpendingProjectionService;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Composição e exclusões paginadas, sempre na revisão exibida pelo indicador. */
@Service
public class BudgetEntriesService {

  private static final UUID UNCATEGORIZED = SpendingCategories.UNCATEGORIZED_ID;

  private final SpendingProjectionService projectionService;
  private final BudgetEntryCursorService cursorService;
  private final CategoryService categoryService;

  public BudgetEntriesService(
      SpendingProjectionService projectionService,
      BudgetEntryCursorService cursorService,
      CategoryService categoryService) {
    this.projectionService = projectionService;
    this.cursorService = cursorService;
    this.categoryService = categoryService;
  }

  // A leitura pode registrar AUTHORIZATION_DENIED quando o alvo não pertence ao titular; a
  // transação não é readOnly para preservar a auditoria sanitizada junto ao 404.
  @Transactional(isolation = Isolation.REPEATABLE_READ)
  public BudgetEntryPageView entries(
      UUID userId,
      YearMonth month,
      String scopeValue,
      UUID categoryId,
      String viewValue,
      String expectedRevision,
      String cursor,
      int pageSize) {
    Scope scope = Scope.parse(scopeValue);
    View view = View.parse(viewValue);
    if (scope == Scope.CATEGORY) {
      if (categoryId == null) {
        throw new ValidationException("categoryId", "Informe a categoria do detalhe.");
      }
      requireOwnedCategory(userId, categoryId);
    } else if (categoryId != null) {
      throw new ValidationException("categoryId", "A categoria só é aceita no escopo CATEGORY.");
    }
    if (pageSize < 1 || pageSize > 100) {
      throw new ValidationException("pageSize", "O tamanho da página deve estar entre 1 e 100.");
    }
    boolean hasRevision = expectedRevision != null && !expectedRevision.isBlank();
    boolean hasCursor = cursor != null && !cursor.isBlank();
    if (hasRevision == hasCursor) {
      throw new ValidationException(
          "expectedRevision", "Envie exatamente um entre expectedRevision e cursor.");
    }

    SpendingProjection projection = projectionService.month(userId, month);
    BudgetEntryCursorService.CursorClaims claims = null;
    if (hasCursor) {
      claims = cursorService.read(userId, cursor);
      if (!claims.month().equals(month)
          || !claims.scope().equals(scope.name())
          || !java.util.Objects.equals(claims.categoryId(), categoryId)
          || !claims.view().equals(view.name())) {
        throw new ValidationException("cursor", "O cursor não pertence a esta consulta.");
      }
      if (!claims.revision().equals(projection.revision())) {
        throw changed();
      }
    } else if (!expectedRevision.equals(projection.revision())) {
      throw changed();
    }

    List<Item> items = new ArrayList<>();
    if (view == View.CONTRIBUTIONS) {
      for (SpendingLine line : projection.lines()) {
        if (matches(scope, categoryId, line.allocatedCategoryId())) {
          items.add(new Item(line.occurredOn(), line.lineId(), fromLine(line)));
        }
      }
    } else {
      for (SpendingExclusion exclusion : projection.exclusions()) {
        if (matches(scope, categoryId, exclusion.allocatedCategoryId())) {
          items.add(new Item(exclusion.occurredOn(), exclusion.lineId(), fromExclusion(exclusion)));
        }
      }
    }
    items.sort(
        Comparator.comparing(Item::occurredOn)
            .reversed()
            .thenComparing(Item::lineId, Comparator.reverseOrder()));
    if (claims != null) {
      BudgetEntryCursorService.CursorClaims position = claims;
      items =
          items.stream()
              .filter(
                  item ->
                      item.occurredOn().isBefore(position.occurredOn())
                          || (item.occurredOn().equals(position.occurredOn())
                              && item.lineId().compareTo(position.lineId()) < 0))
              .toList();
    }
    boolean hasMore = items.size() > pageSize;
    List<Item> page = hasMore ? items.subList(0, pageSize) : items;
    String nextCursor =
        hasMore && !page.isEmpty()
            ? cursorService.issue(
                userId,
                month,
                projection.revision(),
                scope.name(),
                categoryId,
                view.name(),
                page.getLast().occurredOn(),
                page.getLast().lineId())
            : null;
    List<BudgetEntryView> views = page.stream().map(Item::view).toList();
    return new BudgetEntryPageView(views, nextCursor, hasMore);
  }

  private void requireOwnedCategory(UUID userId, UUID categoryId) {
    categoryService.requireOwnedCategoryForBudgetRead(userId, categoryId);
  }

  private static boolean matches(Scope scope, UUID categoryId, UUID allocatedCategoryId) {
    return switch (scope) {
      case GENERAL -> true;
      case CATEGORY -> java.util.Objects.equals(categoryId, allocatedCategoryId);
      case UNCATEGORIZED -> UNCATEGORIZED.equals(allocatedCategoryId);
    };
  }

  private static BudgetEntryView fromLine(SpendingLine line) {
    return new BudgetEntryView(
        line.lineId(),
        line.sourceType(),
        line.sourceId(),
        line.transactionId(),
        line.invoiceId(),
        line.itemId(),
        line.paymentId(),
        line.occurredOn(),
        line.description(),
        line.origin(),
        line.sourceCategoryId(),
        line.allocatedCategoryId(),
        Money.plain(line.originalAmount()),
        line.originalCurrency(),
        Money.plain(line.contribution()),
        line.purchaseId(),
        line.received() == null ? null : Money.plain(line.received()),
        line.acceptedAgainstPurchase() == null ? null : Money.plain(line.acceptedAgainstPurchase()),
        line.appliedToMonth() == null ? null : Money.plain(line.appliedToMonth()),
        line.unappliedAmount() == null ? null : Money.plain(line.unappliedAmount()),
        line.reasonCode(),
        null,
        line.analysisDate(),
        line.analysisDateSource());
  }

  private static BudgetEntryView fromExclusion(SpendingExclusion exclusion) {
    return new BudgetEntryView(
        exclusion.lineId(),
        exclusion.sourceType(),
        exclusion.sourceId(),
        exclusion.transactionId(),
        exclusion.invoiceId(),
        exclusion.itemId(),
        exclusion.paymentId(),
        exclusion.occurredOn(),
        exclusion.description(),
        exclusion.origin(),
        exclusion.sourceCategoryId(),
        exclusion.allocatedCategoryId(),
        Money.plain(exclusion.originalAmount()),
        exclusion.originalCurrency(),
        null,
        null,
        null,
        null,
        null,
        null,
        exclusion.reasonCode(),
        exclusion.reasonGroup(),
        exclusion.occurredOn(),
        AnalysisDateSource.POSTED);
  }

  private static ConflictException changed() {
    return new ConflictException(
        "SPENDING_VIEW_CHANGED", "Os lançamentos mudaram. Abra a composição atualizada.");
  }

  private enum Scope {
    GENERAL,
    CATEGORY,
    UNCATEGORIZED;

    static Scope parse(String value) {
      if (value == null || value.isBlank()) {
        throw new ValidationException("scope", "Informe o escopo do detalhe.");
      }
      try {
        return valueOf(value.trim().toUpperCase(java.util.Locale.ROOT));
      } catch (IllegalArgumentException exception) {
        throw new ValidationException("scope", "Escopo inválido.");
      }
    }
  }

  private enum View {
    CONTRIBUTIONS,
    EXCLUSIONS;

    static View parse(String value) {
      if (value == null || value.isBlank()) {
        return CONTRIBUTIONS;
      }
      try {
        return valueOf(value.trim().toUpperCase(java.util.Locale.ROOT));
      } catch (IllegalArgumentException exception) {
        throw new ValidationException("view", "Visão inválida.");
      }
    }
  }

  private record Item(java.time.LocalDate occurredOn, String lineId, BudgetEntryView view) {}
}

package com.deltafinance.reporting.application;

import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.pagination.CursorPage;
import com.deltafinance.shared.pagination.PageRequest;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Drill-down dos totais do dashboard.
 *
 * <p>Usa exatamente a mesma projeção de {@link ReportingService}, garantindo que a soma das
 * entradas corresponda ao indicador que as originou. Entradas são ordenadas por data e
 * identificador locais, com cursor opaco.
 */
@Service
public class DrillDownService {

  private final ReportingService reportingService;
  private final SpendingProjectionService spendingProjectionService;
  private final SpendingEntryCursorService spendingCursorService;

  public DrillDownService(
      ReportingService reportingService,
      SpendingProjectionService spendingProjectionService,
      SpendingEntryCursorService spendingCursorService) {
    this.reportingService = reportingService;
    this.spendingProjectionService = spendingProjectionService;
    this.spendingCursorService = spendingCursorService;
  }

  public CursorPage<ReportEntryView> entries(UUID userId, ReportQuery query, PageRequest page) {
    List<ReportEntry> entries = new ArrayList<>(reportingService.entries(userId, query));
    // O detalhe legado mantém o comportamento anterior sem linhas de valor zero; a composição
    // nova (contributions) preserva os componentes de excedente para explicar a parcela truncada.
    entries.removeIf(
        entry ->
            entry.direction() == ReportEntry.Direction.EXPENSE_REDUCTION
                && entry.amount().signum() == 0);
    entries.sort(
        Comparator.comparing(ReportEntry::occurredOn)
            .reversed()
            .thenComparing(ReportEntry::id, Comparator.reverseOrder()));

    Cursor cursor = decode(page.cursor());
    List<ReportEntry> filtered = entries;
    if (cursor != null) {
      filtered =
          entries.stream()
              .filter(
                  entry ->
                      entry.occurredOn().isBefore(cursor.occurredOn())
                          || (entry.occurredOn().equals(cursor.occurredOn())
                              && entry.id().compareTo(cursor.id()) < 0))
              .toList();
    }

    boolean hasMore = filtered.size() > page.limit();
    List<ReportEntry> slice = hasMore ? filtered.subList(0, page.limit()) : filtered;
    List<ReportEntryView> views = slice.stream().map(ReportEntryView::from).toList();
    String nextCursor =
        hasMore && !slice.isEmpty()
            ? encode(slice.getLast().occurredOn(), slice.getLast().id())
            : null;
    return hasMore ? CursorPage.of(views, nextCursor) : CursorPage.last(views);
  }

  /**
   * Composição de despesas na revisão do indicador, com a categoria aplicada após o rateio.
   *
   * <p>É o mesmo conjunto materializado usado pelo orçamento. O cursor fica vinculado ao titular,
   * aos filtros, ao alvo e à revisão da leitura.
   */
  public ContributionsResult contributions(
      UUID userId, ReportQuery query, String expectedRevision, String cursor, PageRequest page) {
    if (query.direction() != null && !"EXPENSE".equalsIgnoreCase(query.direction())) {
      throw new ValidationException(
          "direction", "A composição de despesas aceita somente a direção EXPENSE.");
    }
    SpendingProjection projection =
        spendingProjectionService.projectionForDestination(userId, query, query.categoryId());
    String context = context(query);
    boolean hasRevision = expectedRevision != null && !expectedRevision.isBlank();
    boolean hasCursor = cursor != null && !cursor.isBlank();
    if (hasRevision == hasCursor) {
      throw new ValidationException(
          "expectedRevision", "Envie exatamente um entre expectedRevision e cursor.");
    }
    SpendingEntryCursorService.CursorClaims claims = null;
    if (hasCursor) {
      claims = spendingCursorService.read(userId, cursor);
      if (!claims.context().equals(context)) {
        throw new ValidationException("cursor", "O cursor não pertence a esta consulta.");
      }
      if (!claims.revision().equals(projection.revision())) {
        throw changed();
      }
    } else if (!expectedRevision.equals(projection.revision())) {
      throw changed();
    }

    List<SpendingLine> lines =
        projection.lines().stream()
            .filter(
                line ->
                    line.contribution().signum() != 0
                        || (line.unappliedAmount() != null && line.unappliedAmount().signum() > 0))
            .sorted(
                Comparator.comparing(SpendingLine::occurredOn)
                    .reversed()
                    .thenComparing(SpendingLine::lineId, Comparator.reverseOrder()))
            .toList();
    if (claims != null) {
      SpendingEntryCursorService.CursorClaims position = claims;
      lines =
          lines.stream()
              .filter(
                  line ->
                      line.occurredOn().isBefore(position.occurredOn())
                          || (line.occurredOn().equals(position.occurredOn())
                              && line.lineId().compareTo(position.lineId()) < 0))
              .toList();
    }
    boolean hasMore = lines.size() > page.limit();
    List<SpendingLine> slice = hasMore ? lines.subList(0, page.limit()) : lines;
    List<ReportEntryView> views = slice.stream().map(ReportEntryView::fromLine).toList();
    String nextCursor =
        hasMore && !slice.isEmpty()
            ? spendingCursorService.issue(
                userId,
                context,
                projection.revision(),
                slice.getLast().occurredOn(),
                slice.getLast().lineId())
            : null;
    CursorPage<ReportEntryView> result =
        hasMore ? CursorPage.of(views, nextCursor) : CursorPage.last(views);
    return new ContributionsResult(result, projection.revision());
  }

  private static String context(ReportQuery query) {
    List<UUID> accountIds =
        query.accountIds() == null
            ? List.of()
            : query.accountIds().stream().filter(java.util.Objects::nonNull).sorted().toList();
    return String.join(
        "\u001e",
        String.valueOf(query.from()),
        String.valueOf(query.to()),
        String.valueOf(query.period()),
        accountIds.toString(),
        String.valueOf(query.categoryId()),
        String.valueOf(query.type()),
        String.valueOf(query.origin()),
        String.valueOf(query.minAmount()),
        String.valueOf(query.maxAmount()),
        String.valueOf(query.direction()),
        String.valueOf(query.tagId()));
  }

  private static String encode(LocalDate occurredOn, UUID id) {
    String raw = occurredOn + "|" + id;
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
          LocalDate.parse(raw.substring(0, separator)),
          UUID.fromString(raw.substring(separator + 1)));
    } catch (RuntimeException exception) {
      throw new ValidationException("cursor", "Cursor inválido.");
    }
  }

  private static com.deltafinance.shared.errors.ConflictException changed() {
    return new com.deltafinance.shared.errors.ConflictException(
        "SPENDING_VIEW_CHANGED", "Os lançamentos mudaram. Abra a composição atualizada.");
  }

  private record Cursor(LocalDate occurredOn, UUID id) {}

  /** Página e revisão produzidas pela mesma leitura. */
  public record ContributionsResult(CursorPage<ReportEntryView> page, String revision) {}
}

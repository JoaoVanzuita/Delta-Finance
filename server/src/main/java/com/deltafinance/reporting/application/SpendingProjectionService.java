package com.deltafinance.reporting.application;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Apuração de despesas compartilhada.
 *
 * <p>O Dashboard e o orçamento consomem exatamente as mesmas linhas materializadas, inclusive
 * abatimentos redistribuídos e exclusões. A revisão identifica a projeção exibida e muda quando
 * qualquer dado efetivo da composição muda, mesmo que o total permaneça igual.
 */
@Service
public class SpendingProjectionService {

  private final ReportQueryResolver queryResolver;
  private final ReportEntryAssembler entryAssembler;
  private final SpendingAllocator allocator;

  public SpendingProjectionService(
      ReportQueryResolver queryResolver,
      ReportEntryAssembler entryAssembler,
      SpendingAllocator allocator) {
    this.queryResolver = queryResolver;
    this.entryAssembler = entryAssembler;
    this.allocator = allocator;
  }

  /** Projeção do mês civil fechado, todas as contas do titular, sem filtros do Dashboard. */
  public SpendingProjection month(UUID userId, YearMonth month) {
    ReportQuery query =
        new ReportQuery(
            month.atDay(1),
            month.atEndOfMonth(),
            "MONTH",
            null,
            null,
            null,
            null,
            null,
            null,
            null);
    return projection(userId, query);
  }

  /** Projeção para os filtros de um indicador do Dashboard. */
  public SpendingProjection projection(UUID userId, ReportQuery query) {
    ResolvedReportQuery resolved = queryResolver.resolve(userId, query);
    List<ReportEntry> entries = entryAssembler.entries(userId, resolved);
    List<SpendingExclusion> exclusions = entryAssembler.exclusions(userId, resolved);
    return allocatedWithRevision(resolved, entries, exclusions);
  }

  /**
   * Projeção com a categoria aplicada ao destino, depois do rateio.
   *
   * <p>O rateio pode mover um abatimento para outra categoria; filtrar a origem antes da alocação
   * produziria um detalhe diferente do indicador. A revisão continua sendo a do conjunto completo,
   * pois uma correção fora da categoria também pode alterar o rateio exibido.
   */
  public SpendingProjection projectionForDestination(
      UUID userId, ReportQuery query, UUID categoryId) {
    SpendingProjection full = projection(userId, query.withoutCategory());
    if (categoryId == null) {
      return full;
    }
    List<SpendingLine> lines =
        full.lines().stream()
            .filter(line -> categoryId.equals(line.allocatedCategoryId()))
            .toList();
    List<SpendingExclusion> exclusions =
        full.exclusions().stream()
            .filter(exclusion -> categoryId.equals(exclusion.allocatedCategoryId()))
            .toList();
    Map<UUID, BigDecimal> totals = new java.util.LinkedHashMap<>();
    BigDecimal total = BigDecimal.ZERO;
    for (SpendingLine line : lines) {
      totals.merge(line.allocatedCategoryId(), line.contribution(), BigDecimal::add);
      total = total.add(line.contribution());
    }
    totals.replaceAll((ignored, value) -> com.deltafinance.shared.money.Money.scaled(value));
    return new SpendingProjection(
        full.from(),
        full.to(),
        List.copyOf(lines),
        List.copyOf(exclusions),
        Map.copyOf(totals),
        com.deltafinance.shared.money.Money.scaled(total),
        full.revision());
  }

  /** Alocação a partir de entradas já montadas, usada pelo resumo do Dashboard. */
  SpendingProjection allocate(ResolvedReportQuery resolved, List<ReportEntry> entries) {
    return allocatedWithRevision(resolved, entries, List.of());
  }

  /** Alocação com exclusões já montadas na mesma leitura. */
  public SpendingProjection allocate(
      ResolvedReportQuery resolved, List<ReportEntry> entries, List<SpendingExclusion> exclusions) {
    return allocatedWithRevision(resolved, entries, exclusions);
  }

  private SpendingProjection allocatedWithRevision(
      ResolvedReportQuery resolved, List<ReportEntry> entries, List<SpendingExclusion> exclusions) {
    SpendingProjection allocated =
        allocator.allocate(resolved.from(), resolved.to(), entries, exclusions);
    String revision = revision(allocated);
    return new SpendingProjection(
        allocated.from(),
        allocated.to(),
        allocated.lines(),
        allocated.exclusions(),
        allocated.totalsByCategory(),
        allocated.total(),
        revision);
  }

  /** Revisão opaca e determinística da projeção apresentada. */
  public String revision(SpendingProjection projection) {
    StringBuilder canonical = new StringBuilder();
    List<SpendingLine> lines = new ArrayList<>(projection.lines());
    lines.sort(Comparator.comparing(SpendingLine::lineId));
    for (SpendingLine line : lines) {
      canonical
          .append(line.lineId())
          .append('|')
          .append(line.sourceId())
          .append('|')
          .append(line.allocatedCategoryId())
          .append('|')
          .append(line.sourceCategoryId())
          .append('|')
          .append(line.contribution().toPlainString())
          .append('|')
          .append(line.occurredOn())
          .append('|')
          .append(line.analysisDate())
          .append('|')
          .append(line.analysisDateSource())
          .append('|')
          .append(line.description() == null ? "" : line.description())
          .append('|')
          .append(line.received() == null ? "" : line.received().toPlainString())
          .append('|')
          .append(
              line.acceptedAgainstPurchase() == null
                  ? ""
                  : line.acceptedAgainstPurchase().toPlainString())
          .append('|')
          .append(line.appliedToMonth() == null ? "" : line.appliedToMonth().toPlainString())
          .append('|')
          .append(line.unappliedAmount() == null ? "" : line.unappliedAmount().toPlainString())
          .append('|')
          .append(line.reasonCode() == null ? "" : line.reasonCode())
          .append('\n');
    }
    List<SpendingExclusion> exclusions = new ArrayList<>(projection.exclusions());
    exclusions.sort(Comparator.comparing(SpendingExclusion::lineId));
    for (SpendingExclusion exclusion : exclusions) {
      canonical
          .append(exclusion.lineId())
          .append('|')
          .append(exclusion.sourceId())
          .append('|')
          .append(exclusion.reasonCode())
          .append('|')
          .append(exclusion.originalAmount().toPlainString())
          .append('|')
          .append(exclusion.occurredOn())
          .append('|')
          .append(exclusion.description() == null ? "" : exclusion.description())
          .append('\n');
    }
    try {
      byte[] digest =
          MessageDigest.getInstance("SHA-256")
              .digest(canonical.toString().getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest);
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 indisponível", exception);
    }
  }
}

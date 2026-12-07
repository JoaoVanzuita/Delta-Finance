package com.deltafinance.reporting.api;

import com.deltafinance.reporting.application.DashboardBucketView;
import com.deltafinance.reporting.application.DashboardCategoryView;
import com.deltafinance.reporting.application.DashboardSummaryView;
import com.deltafinance.reporting.application.DrillDownService;
import com.deltafinance.reporting.application.ReportEntryView;
import com.deltafinance.reporting.application.ReportQuery;
import com.deltafinance.reporting.application.ReportingService;
import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.pagination.CursorPage;
import com.deltafinance.shared.pagination.PageRequest;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Dashboard, distribuição por categoria, série temporal e drill-down. */
@RestController
@RequestMapping("/api/v1")
public class DashboardController {

  private static final String SPENDING_REVISION = "Spending-Revision";

  private final ReportingService reportingService;
  private final DrillDownService drillDownService;
  private final AuthenticatedUser authenticatedUser;

  public DashboardController(
      ReportingService reportingService,
      DrillDownService drillDownService,
      AuthenticatedUser authenticatedUser) {
    this.reportingService = reportingService;
    this.drillDownService = drillDownService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping("/dashboard/summary")
  public org.springframework.http.ResponseEntity<DashboardSummaryView> summary(
      @RequestParam(required = false) String period,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) List<UUID> accountId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String type,
      @RequestParam(required = false) String origin,
      @RequestParam(required = false) String minAmount,
      @RequestParam(required = false) String maxAmount) {
    ReportQuery query =
        query(
            period,
            from,
            to,
            accountId,
            categoryId,
            type,
            origin,
            minAmount,
            maxAmount,
            null,
            null);
    UUID userId = authenticatedUser.requireId();
    com.deltafinance.reporting.application.ReportingService.SummaryResult result =
        reportingService.summaryWithRevision(userId, query);
    return org.springframework.http.ResponseEntity.ok()
        .header("Spending-Revision", result.revision())
        .body(result.summary());
  }

  @GetMapping("/dashboard/categories")
  public org.springframework.http.ResponseEntity<List<DashboardCategoryView>> categories(
      @RequestParam(required = false) String period,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) List<UUID> accountId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String type,
      @RequestParam(required = false) String origin,
      @RequestParam(required = false) String minAmount,
      @RequestParam(required = false) String maxAmount,
      @RequestParam(required = false) String direction) {
    boolean incomeOnly = "INCOME".equalsIgnoreCase(direction);
    ReportQuery query =
        query(
            period,
            from,
            to,
            accountId,
            categoryId,
            type,
            origin,
            minAmount,
            maxAmount,
            direction,
            null);
    UUID userId = authenticatedUser.requireId();
    com.deltafinance.reporting.application.ReportingService.CategoriesResult result =
        reportingService.categoriesWithRevision(userId, query, incomeOnly);
    return org.springframework.http.ResponseEntity.ok()
        .header("Spending-Revision", result.revision())
        .body(List.copyOf(result.categories()));
  }

  @GetMapping("/dashboard/timeseries")
  public List<DashboardBucketView> timeseries(
      @RequestParam(required = false) String period,
      @RequestParam(required = false) String bucket,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) List<UUID> accountId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String type,
      @RequestParam(required = false) String origin,
      @RequestParam(required = false) String minAmount,
      @RequestParam(required = false) String maxAmount) {
    List<DashboardBucketView> views =
        reportingService.timeseries(
            authenticatedUser.requireId(),
            query(
                period,
                from,
                to,
                accountId,
                categoryId,
                type,
                origin,
                minAmount,
                maxAmount,
                null,
                null),
            bucket);
    return List.copyOf(views);
  }

  @GetMapping("/reports/entries")
  public org.springframework.http.ResponseEntity<ReportEntryPageResponse> entries(
      @RequestParam(required = false) String period,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) List<UUID> accountId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String type,
      @RequestParam(required = false) String origin,
      @RequestParam(required = false) String minAmount,
      @RequestParam(required = false) String maxAmount,
      @RequestParam(required = false) String direction,
      @RequestParam(required = false) UUID tagId,
      @RequestParam(required = false) String view,
      @RequestParam(required = false) String expectedRevision,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int limit) {
    ReportQuery reportQuery =
        query(
            period,
            from,
            to,
            accountId,
            categoryId,
            type,
            origin,
            minAmount,
            maxAmount,
            direction,
            tagId);
    UUID userId = authenticatedUser.requireId();
    if (view != null && !view.isBlank()) {
      if (!"CONTRIBUTIONS".equalsIgnoreCase(view)) {
        throw new ValidationException("view", "O Dashboard aceita somente a visão CONTRIBUTIONS.");
      }
      DrillDownService.ContributionsResult result =
          drillDownService.contributions(
              userId, reportQuery, expectedRevision, cursor, PageRequest.of(limit, null));
      return org.springframework.http.ResponseEntity.ok()
          .header(SPENDING_REVISION, result.revision())
          .body(ReportEntryPageResponse.from(result.page()));
    }
    if (expectedRevision != null && !expectedRevision.isBlank()) {
      throw new ValidationException(
          "expectedRevision", "A revisão só é aceita na visão CONTRIBUTIONS.");
    }
    CursorPage<ReportEntryView> page =
        drillDownService.entries(userId, reportQuery, PageRequest.of(limit, cursor));
    return org.springframework.http.ResponseEntity.ok().body(ReportEntryPageResponse.from(page));
  }

  private static ReportQuery query(
      String period,
      LocalDate from,
      LocalDate to,
      List<UUID> accountId,
      UUID categoryId,
      String type,
      String origin,
      String minAmount,
      String maxAmount,
      String direction,
      UUID tagId) {
    return new ReportQuery(
        from,
        to,
        period,
        accountId,
        categoryId,
        type,
        origin,
        minAmount,
        maxAmount,
        direction,
        tagId);
  }
}

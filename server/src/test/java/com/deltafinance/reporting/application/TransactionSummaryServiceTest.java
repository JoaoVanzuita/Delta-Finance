package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.deltafinance.reporting.application.ReportEntry.Direction;
import com.deltafinance.reporting.application.TransactionSummaryExclusionView.Reason;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.SearchCoverage;
import com.deltafinance.transactions.application.SearchCriteria;
import com.deltafinance.transactions.application.TransactionQueryService;
import com.deltafinance.transactions.application.TransactionSearchQueryService;
import com.deltafinance.transactions.config.SearchProperties;
import com.deltafinance.transactions.domain.TransactionStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** Mapeamento dos filtros de Transações sobre a projeção de gastos. */
class TransactionSummaryServiceTest {

  private static final UUID USER = UUID.randomUUID();
  private static final UUID FOOD = UUID.randomUUID();
  private static final UUID COFFEE_TX = UUID.randomUUID();
  private static final UUID OTHER_TX = UUID.randomUUID();
  private static final UUID SALARY_TX = UUID.randomUUID();
  private static final LocalDate DAY = LocalDate.of(2026, 11, 10);

  private final List<ReportEntry> entries = new ArrayList<>();
  private final List<SpendingExclusion> exclusions = new ArrayList<>();
  private ReportQueryResolver resolver;
  private TransactionSearchQueryService search;
  private TransactionQueryService transactions;
  private SearchProperties properties;
  private TransactionSummaryService service;

  @BeforeEach
  void setUp() {
    resolver = mock(ReportQueryResolver.class);
    ReportEntryAssembler assembler = mock(ReportEntryAssembler.class);
    search = mock(TransactionSearchQueryService.class);
    transactions = mock(TransactionQueryService.class);
    properties = new SearchProperties();
    SpendingAllocator allocator = new SpendingAllocator();
    service =
        new TransactionSummaryService(
            resolver,
            assembler,
            new SpendingProjectionService(resolver, assembler, allocator),
            new ReportCategoryAggregator(),
            search,
            transactions,
            new com.deltafinance.transactions.application.TransactionMatchingService(
                java.util.List.of()),
            properties,
            Clock.fixed(Instant.parse("2026-11-22T12:00:00Z"), ZoneId.of("America/Sao_Paulo")));
    when(resolver.resolve(any(), any()))
        .thenAnswer(invocation -> resolved(invocation.getArgument(1)));
    when(assembler.entries(any(), any())).thenAnswer(invocation -> new ArrayList<>(entries));
    when(assembler.monthlyEntries(any(), any())).thenAnswer(invocation -> new ArrayList<>(entries));
    when(assembler.exclusions(any(), any())).thenAnswer(invocation -> new ArrayList<>(exclusions));
    when(assembler.analyze(any(), any()))
        .thenAnswer(
            invocation ->
                new com.deltafinance.reporting.application.ReportEntryAssembler.Analysis(
                    new ArrayList<>(entries), new ArrayList<>(exclusions)));

    entries.add(entry(COFFEE_TX, "-12.00", Direction.EXPENSE));
    entries.add(entry(OTHER_TX, "-40.00", Direction.EXPENSE));
    entries.add(entry(SALARY_TX, "1000.00", Direction.INCOME));
  }

  @Test
  void somaEntradasSaidasEResultado() {
    TransactionSummaryView view = summary(criteria().build());

    assertThat(view.expenses()).isEqualTo("52.00");
    assertThat(view.income()).isEqualTo("1000.00");
    assertThat(view.result()).isEqualTo("948.00");
    assertThat(view.countedCount()).isEqualTo(3);
    assertThat(view.scope()).isEqualTo(TransactionSummaryView.Scope.PERIOD);
    assertThat(view.months()).hasSize(12);
    assertThat(view.months().getLast().month()).isEqualTo("2026-11");
    assertThat(view.months().getLast().expenses()).isEqualTo("52.00");
    assertThat(view.coverage()).isNull();
  }

  @Test
  void semPeriodoCobreOsUltimosDozeMeses() {
    TransactionSummaryView view = summary(criteria().period(null, null).build());

    assertThat(view.scope()).isEqualTo(TransactionSummaryView.Scope.LAST_12_MONTHS);
    assertThat(view.from()).isEqualTo(LocalDate.of(2025, 12, 1));
    assertThat(view.to()).isEqualTo(LocalDate.of(2026, 11, 22));
  }

  @Test
  void buscaInterseccionaPelosIdsERepetePeriodoNaProjecao() {
    when(search.matchingIds(any(), any(), anyInt()))
        .thenReturn(
            new TransactionSearchQueryService.MatchingIds(
                List.of(COFFEE_TX), false, new SearchCoverage("PARTIAL", 1, 3)));
    exclusions.add(exclusion(COFFEE_TX, "OWN_TRANSFER", "-5.00", "BRL"));
    exclusions.add(exclusion(OTHER_TX, "OWN_TRANSFER", "-7.00", "BRL"));

    TransactionSummaryView view = summary(criteria().term("cafe").build());

    assertThat(view.expenses()).isEqualTo("12.00");
    assertThat(view.income()).isEqualTo("0.00");
    assertThat(view.excluded())
        .containsExactly(new TransactionSummaryExclusionView(Reason.OWN_TRANSFER, 1, "5.00"));
    assertThat(view.coverage().status()).isEqualTo("PARTIAL");
  }

  @Test
  void buscaAcimaDoTetoERecusada() {
    when(search.matchingIds(any(), any(), anyInt()))
        .thenReturn(
            new TransactionSearchQueryService.MatchingIds(
                List.of(COFFEE_TX), true, new SearchCoverage("FULL", 1, 1)));

    assertThatThrownBy(() -> summary(criteria().term("cafe").build()))
        .isInstanceOfSatisfying(
            ApiException.class, error -> assertThat(error.code()).isEqualTo("SUMMARY_TOO_LARGE"));
  }

  @Test
  void recorteSemBuscaAcimaDoTetoERecusado() {
    properties.setMaxAmountScan(2);

    assertThatThrownBy(() -> summary(criteria().build()))
        .isInstanceOfSatisfying(
            ApiException.class, error -> assertThat(error.code()).isEqualTo("SUMMARY_TOO_LARGE"));
  }

  @Test
  void statusPendenteZeraOsTotaisEMostraPendentes() {
    UUID pending = UUID.randomUUID();
    when(transactions.idsWithStatus(USER, TransactionStatus.PENDING)).thenReturn(Set.of(pending));
    exclusions.add(exclusion(pending, "PENDING_PURCHASE", "-30.00", "BRL"));

    TransactionSummaryView view = summary(criteria().status("PENDING").build());

    assertThat(view.expenses()).isEqualTo("0.00");
    assertThat(view.income()).isEqualTo("0.00");
    assertThat(view.excluded())
        .containsExactly(new TransactionSummaryExclusionView(Reason.PENDING, 1, "30.00"));
  }

  @Test
  void moedaEstrangeiraNaoSomaEmReais() {
    exclusions.add(exclusion(UUID.randomUUID(), "FOREIGN_CURRENCY", "-20.00", "USD"));
    exclusions.add(exclusion(UUID.randomUUID(), "OWN_TRANSFER", "-7.00", "BRL"));

    TransactionSummaryView view = summary(criteria().currency("USD").build());

    assertThat(view.expenses()).isEqualTo("0.00");
    assertThat(view.income()).isEqualTo("0.00");
    assertThat(view.otherCurrencies())
        .containsExactly(new TransactionSummaryCurrencyView("USD", 1, "0.00", "20.00"));
    assertThat(view.excluded())
        .containsExactly(new TransactionSummaryExclusionView(Reason.FOREIGN_CURRENCY, 1, null));
  }

  @Test
  void agrupaOQueFicouForaPorMotivo() {
    for (String reason :
        List.of(
            "OWN_TRANSFER",
            "INVESTMENT_MOVEMENT",
            "INVOICE_PAYMENT",
            "SOURCE_REMOVED",
            "UNLINKED_REFUND",
            "NO_EXPENSE_EFFECT",
            "INCOME")) {
      exclusions.add(exclusion(UUID.randomUUID(), reason, "-10.00", "BRL"));
    }

    assertThat(summary(criteria().build()).excluded())
        .containsExactly(
            new TransactionSummaryExclusionView(Reason.OWN_TRANSFER, 2, "20.00"),
            new TransactionSummaryExclusionView(Reason.INVOICE_PAYMENT, 1, "10.00"),
            new TransactionSummaryExclusionView(Reason.OTHER, 2, "20.00"));
  }

  @Test
  void removidasNaOrigemSoApareceNoFiltroTodas() {
    exclusions.add(exclusion(UUID.randomUUID(), "SOURCE_REMOVED", "-10.00", "BRL"));

    assertThat(summary(criteria().build()).excluded()).isEmpty();
    assertThat(summary(criteria().status("ALL").build()).excluded())
        .containsExactly(new TransactionSummaryExclusionView(Reason.OTHER, 1, "10.00"));
  }

  @Test
  void semCategoriaUsaOGrupoVirtualDoDashboard() {
    summary(criteria().uncategorized().build());

    ArgumentCaptor<ReportQuery> query = ArgumentCaptor.forClass(ReportQuery.class);
    verify(resolver, org.mockito.Mockito.atLeastOnce()).resolve(any(), query.capture());
    assertThat(query.getAllValues())
        .extracting(ReportQuery::categoryId)
        .contains(SpendingCategories.UNCATEGORIZED_ID);
  }

  @Test
  void recursoAlheioDevolveTotaisVazios() {
    org.mockito.Mockito.doThrow(new NotFoundException()).when(resolver).resolve(any(), any());

    TransactionSummaryView view = summary(criteria().build());

    assertThat(view.expenses()).isEqualTo("0.00");
    assertThat(view.countedCount()).isZero();
    assertThat(view.excluded()).isEmpty();
    assertThat(view.months()).hasSize(12);
  }

  private TransactionSummaryView summary(SearchCriteria criteria) {
    return service.summary(USER, criteria).summary();
  }

  private static ReportEntry entry(UUID id, String amount, Direction direction) {
    return new ReportEntry(
        id,
        "TRANSACTION",
        id,
        "MANUAL",
        DAY,
        new BigDecimal(amount),
        "Lançamento",
        FOOD,
        UUID.randomUUID(),
        null,
        id,
        null,
        "DEBIT",
        direction);
  }

  private static SpendingExclusion exclusion(
      UUID transaction, String reason, String amount, String currency) {
    return new SpendingExclusion(
        transaction + reason,
        "TRANSACTION",
        transaction,
        transaction,
        null,
        null,
        null,
        DAY,
        "Lançamento",
        "MANUAL",
        FOOD,
        FOOD,
        new BigDecimal(amount),
        currency,
        reason);
  }

  private static ResolvedReportQuery resolved(ReportQuery query) {
    return new ResolvedReportQuery(
        query.from(),
        query.to(),
        query.to().plusDays(1),
        ReportPeriod.MONTH,
        Set.of(),
        query.categoryId(),
        null,
        null,
        null,
        null,
        null,
        List.of(),
        Map.of(),
        Map.of(),
        Set.of(),
        null,
        Map.of());
  }

  private static Criteria criteria() {
    return new Criteria();
  }

  private static final class Criteria {
    private List<String> terms = List.of();
    private boolean uncategorized;
    private String status;
    private String currency;
    private LocalDate from = LocalDate.of(2026, 11, 1);
    private LocalDate to = LocalDate.of(2026, 11, 30);

    Criteria term(String term) {
      terms = List.of(term);
      return this;
    }

    Criteria uncategorized() {
      uncategorized = true;
      return this;
    }

    Criteria status(String value) {
      status = value;
      return this;
    }

    Criteria currency(String value) {
      currency = value;
      return this;
    }

    Criteria period(LocalDate start, LocalDate end) {
      from = start;
      to = end;
      return this;
    }

    SearchCriteria build() {
      return new SearchCriteria(
          terms,
          true,
          null,
          null,
          uncategorized,
          status,
          null,
          null,
          from,
          to,
          currency,
          null,
          null);
    }
  }
}

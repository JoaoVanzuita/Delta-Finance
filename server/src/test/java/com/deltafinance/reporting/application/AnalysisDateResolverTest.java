package com.deltafinance.reporting.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.accounts.domain.CardProfile;
import com.deltafinance.accounts.domain.CardProfileSource;
import com.deltafinance.invoices.application.CardCycleService;
import com.deltafinance.reporting.application.AnalysisDateResolver.AnalysisDate;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AnalysisDateResolverTest {

  private static final LocalDate PURCHASE = LocalDate.of(2026, 10, 28);

  @Test
  void contaQueNaoECartaoUsaDataDoLancamento() {
    AnalysisDate date =
        AnalysisDateResolver.resolve(false, LocalDate.of(2026, 11, 5), null, PURCHASE);
    assertThat(date).isEqualTo(new AnalysisDate(PURCHASE, AnalysisDateSource.POSTED));
  }

  @Test
  void cartaoComFaturaUsaVencimentoDaFatura() {
    AnalysisDate date =
        AnalysisDateResolver.resolve(
            true, LocalDate.of(2026, 12, 5), LocalDate.of(2027, 1, 5), PURCHASE);
    assertThat(date)
        .isEqualTo(new AnalysisDate(LocalDate.of(2026, 12, 5), AnalysisDateSource.INVOICE_DUE));
  }

  @Test
  void cartaoSemFaturaComCicloUsaVencimentoPrevisto() {
    CardCycleService.CardCycle cycle = cycle(25, 5, PURCHASE);
    AnalysisDate date = AnalysisDateResolver.resolve(true, null, cycle.dueDate(), PURCHASE);
    assertThat(date)
        .isEqualTo(new AnalysisDate(LocalDate.of(2026, 12, 5), AnalysisDateSource.PREDICTED_DUE));
  }

  @Test
  void cicloComDia31EmFevereiroUsaUltimoDiaDoMes() {
    CardCycleService.CardCycle cycle = cycle(31, 10, LocalDate.of(2027, 2, 15));
    assertThat(cycle.closingDate()).isEqualTo(LocalDate.of(2027, 2, 28));
    AnalysisDate date =
        AnalysisDateResolver.resolve(true, null, cycle.dueDate(), LocalDate.of(2027, 2, 15));
    assertThat(date)
        .isEqualTo(new AnalysisDate(LocalDate.of(2027, 3, 10), AnalysisDateSource.PREDICTED_DUE));
  }

  @Test
  void cartaoSemCicloUsaDataDaCompraEstimada() {
    AnalysisDate date = AnalysisDateResolver.resolve(true, null, null, PURCHASE);
    assertThat(date).isEqualTo(new AnalysisDate(PURCHASE, AnalysisDateSource.ESTIMATED_PURCHASE));
  }

  private static CardCycleService.CardCycle cycle(int closingDay, int dueDay, LocalDate date) {
    CardProfile profile =
        new CardProfile(
            UUID.randomUUID(), UUID.randomUUID(), closingDay, dueDay, CardProfileSource.USER);
    return new CardCycleService(null, null, null).cycleFor(profile, date);
  }
}

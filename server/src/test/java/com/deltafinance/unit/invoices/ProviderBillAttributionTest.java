package com.deltafinance.unit.invoices;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.invoices.domain.ProviderBillAttribution;
import com.deltafinance.invoices.domain.ProviderBillAttribution.Bill;
import com.deltafinance.invoices.domain.ProviderBillAttribution.Payment;
import com.deltafinance.invoices.domain.ProviderBillAttribution.Result;
import com.deltafinance.invoices.domain.ProviderBillAttribution.State;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ProviderBillAttributionTest {

  private static final UUID OCTOBER = UUID.randomUUID();
  private static final UUID NOVEMBER = UUID.randomUUID();

  @Test
  void pagamentoIntegralDentroDaPropriaBillQuitaOCiclo() {
    Bill october = bill(OCTOBER, "2026-10-01", "2026-10-11", "166.10", "0.00");
    Bill november = bill(NOVEMBER, "2026-11-03", "2026-11-11", "57.42", "0.00");
    Payment octoberPayment = payment("2026-10-05", "166.10");
    Payment novemberPayment = payment("2026-11-11", "57.42");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(
            List.of(november, october),
            Map.of(
                OCTOBER, List.of(octoberPayment),
                NOVEMBER, List.of(novemberPayment)));

    assertThat(result.get(OCTOBER).state()).isEqualTo(State.SAME_CYCLE);
    assertThat(result.get(OCTOBER).appliedToInvoice()).isEqualByComparingTo("166.10");
    assertThat(result.get(OCTOBER).settled()).isTrue();
    assertThat(result.get(NOVEMBER).state()).isEqualTo(State.SAME_CYCLE);
    assertThat(result.get(NOVEMBER).appliedToInvoice()).isEqualByComparingTo("57.42");
    assertThat(result.get(NOVEMBER).settled()).isTrue();
  }

  @Test
  void pagamentoDaBillSeguinteQuitaACicloAnteriorNoPadraoPluggy() {
    Bill september = bill(OCTOBER, "2026-09-05", "2026-09-15", "100.00", "0.00");
    Bill october = bill(NOVEMBER, "2026-10-05", "2026-10-15", "0.00", "12.50");
    Payment payment = payment("2026-09-10", "112.50");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(
            List.of(september, october), Map.of(OCTOBER, List.of(), NOVEMBER, List.of(payment)));

    assertThat(result.get(OCTOBER).state()).isEqualTo(State.NEXT_CYCLE);
    assertThat(result.get(OCTOBER).appliedToInvoice()).isEqualByComparingTo("100.00");
    assertThat(result.get(OCTOBER).financeCharges()).isEqualByComparingTo("12.50");
    assertThat(result.get(OCTOBER).settled()).isTrue();
    assertThat(result.get(NOVEMBER).state()).isEqualTo(State.NONE);
  }

  @Test
  void duasInterpretacoesPlausiveisFicamEmRevisaoSemQuitar() {
    Bill september = bill(OCTOBER, "2026-09-05", "2026-09-15", "100.00", "0.00");
    Bill october = bill(NOVEMBER, "2026-10-05", "2026-10-15", "0.00", "0.00");
    Payment sameCycle = payment("2026-09-10", "100.00");
    Payment nextCycle = payment("2026-09-12", "100.00");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(
            List.of(september, october),
            Map.of(OCTOBER, List.of(sameCycle), NOVEMBER, List.of(nextCycle)));

    assertThat(result.get(OCTOBER).state()).isEqualTo(State.AMBIGUOUS);
    assertThat(result.get(OCTOBER).appliedToInvoice()).isEqualByComparingTo("0.00");
    assertThat(result.get(OCTOBER).settled()).isFalse();
  }

  @Test
  void cadaLiquidacaoEConsumidaUmaVezQuandoReapareceNaBillSeguinte() {
    Bill october = bill(OCTOBER, "2026-10-01", "2026-10-11", "166.10", "0.00");
    Bill november = bill(NOVEMBER, "2026-11-03", "2026-11-11", "57.42", "0.00");
    Payment repeated = payment("2026-10-05", "166.10");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(
            List.of(october, november),
            Map.of(OCTOBER, List.of(repeated), NOVEMBER, List.of(repeated)));

    assertThat(result.get(OCTOBER).state()).isEqualTo(State.SAME_CYCLE);
    assertThat(result.get(OCTOBER).settled()).isTrue();
    assertThat(result.get(NOVEMBER).state()).isEqualTo(State.NONE);
    assertThat(result.get(NOVEMBER).appliedToInvoice()).isEqualByComparingTo("0.00");
  }

  @Test
  void lacunaEntreBillsNaoEstabeleceSucessao() {
    Bill september = bill(UUID.randomUUID(), "2026-09-05", "2026-09-15", "100.00", "0.00");
    Bill november = bill(UUID.randomUUID(), "2026-11-05", "2026-11-15", "0.00", "0.00");
    Payment payment = payment("2026-09-10", "100.00");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(
            List.of(september, november),
            Map.of(september.id(), List.of(), november.id(), List.of(payment)));

    assertThat(result.get(september.id()).state()).isEqualTo(State.NONE);
    assertThat(result.get(september.id()).appliedToInvoice()).isEqualByComparingTo("0.00");
  }

  @Test
  void ultimoCicloSemSucessorAceitaPagamentoParcialNoMesmoCiclo() {
    Bill october = bill(OCTOBER, "2026-10-01", "2026-10-11", "166.10", "0.00");
    Payment partial = payment("2026-10-05", "100.00");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(List.of(october), Map.of(OCTOBER, List.of(partial)));

    assertThat(result.get(OCTOBER).state()).isEqualTo(State.SAME_CYCLE);
    assertThat(result.get(OCTOBER).appliedToInvoice()).isEqualByComparingTo("100.00");
    assertThat(result.get(OCTOBER).settled()).isFalse();
  }

  @Test
  void pagamentoParcialNaBillSeguinteAplicaSoOValorDisponivel() {
    Bill september = bill(OCTOBER, "2026-09-05", "2026-09-15", "300.00", "0.00");
    Bill october = bill(NOVEMBER, "2026-10-05", "2026-10-15", "0.00", "0.00");
    Payment partial = payment("2026-09-10", "100.00");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(
            List.of(september, october), Map.of(OCTOBER, List.of(), NOVEMBER, List.of(partial)));

    assertThat(result.get(OCTOBER).state()).isEqualTo(State.NEXT_CYCLE);
    assertThat(result.get(OCTOBER).appliedToInvoice()).isEqualByComparingTo("100.00");
    assertThat(result.get(OCTOBER).settled()).isFalse();
  }

  @Test
  void moedaDiferenteEPagamentoForaDaJanelaNaoSomam() {
    Bill october = bill(OCTOBER, "2026-10-01", "2026-10-11", "166.10", "0.00");
    Payment foreign = payment("2026-10-05", "166.10", "USD");
    Payment old = payment("2025-10-05", "166.10");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(List.of(october), Map.of(OCTOBER, List.of(foreign, old)));

    assertThat(result.get(OCTOBER).state()).isEqualTo(State.NONE);
    assertThat(result.get(OCTOBER).appliedToInvoice()).isEqualByComparingTo("0.00");
    assertThat(result.get(OCTOBER).ignoredPayments()).isEqualTo(2);
  }

  @Test
  void totaisIguaisEEncargosSeguemAInterpretacaoDoCicloSeguinte() {
    Bill september = bill(OCTOBER, "2026-09-05", "2026-09-15", "100.00", "0.00");
    Bill october = bill(NOVEMBER, "2026-10-05", "2026-10-15", "100.00", "5.00");
    Payment payment = payment("2026-09-10", "105.00");

    Map<UUID, Result> result =
        ProviderBillAttribution.resolve(
            List.of(september, october), Map.of(OCTOBER, List.of(), NOVEMBER, List.of(payment)));

    assertThat(result.get(OCTOBER).state()).isEqualTo(State.NEXT_CYCLE);
    assertThat(result.get(OCTOBER).settled()).isTrue();
    assertThat(result.get(NOVEMBER).state()).isEqualTo(State.NONE);
  }

  private static Bill bill(
      UUID id, String closing, String due, String total, String financeCharges) {
    return new Bill(
        id,
        LocalDate.parse(closing),
        LocalDate.parse(due),
        "BRL",
        new BigDecimal(total),
        new BigDecimal(financeCharges));
  }

  private static Payment payment(String date, String amount) {
    return payment(date, amount, "BRL");
  }

  private static Payment payment(String date, String amount, String currency) {
    return new Payment(UUID.randomUUID(), LocalDate.parse(date), new BigDecimal(amount), currency);
  }
}

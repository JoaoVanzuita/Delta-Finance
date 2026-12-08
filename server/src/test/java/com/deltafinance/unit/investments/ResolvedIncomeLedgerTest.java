package com.deltafinance.unit.investments;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.deltafinance.investments.application.InvestmentIncomeView;
import com.deltafinance.investments.application.ResolvedIncomeLedger;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ResolvedIncomeLedgerTest {

  private static final LocalDate FROM = LocalDate.parse("2026-11-01");
  private static final LocalDate TO = LocalDate.parse("2026-11-30");
  private static final UUID ALFA = UUID.fromString("00000000-0000-0000-0000-00000000000a");

  @Test
  void filtraPeriodoComBordasInclusivasEOrdenaPorDataENome() {
    ResolvedIncomeLedger ledger =
        new ResolvedIncomeLedger(
            List.of(
                item(ALFA, "Beta", "BBBB11", "2026-11-01", "1.00"),
                item(ALFA, "Alfa", "AAAA11", "2026-11-30", "2.00"),
                item(ALFA, "Alfa", "AAAA11", "2026-11-01", "3.00"),
                item(ALFA, "Alfa", "AAAA11", "2026-12-01", "4.00"),
                item(ALFA, "Alfa", "AAAA11", "2026-10-31", "5.00"),
                item(ALFA, "Alfa", "AAAA11", null, "6.00")));

    assertThat(ledger.forPeriod(FROM, TO))
        .extracting(InvestmentIncomeView.Item::amount)
        .containsExactly("2.00", "3.00", "1.00");
  }

  @Test
  void agrupaPorPosicaoPorCodigoEEmUmGrupoSemCodigo() {
    ResolvedIncomeLedger ledger =
        new ResolvedIncomeLedger(
            List.of(
                item(ALFA, "Alfa", "AAAA11", "2026-11-02", "30.00"),
                item(ALFA, "Alfa", "AAAA11", "2026-11-03", "10.00"),
                item(null, null, "ZZZZ11", "2026-11-04", "15.00"),
                item(null, null, "ZZZZ11", "2026-11-05", "5.00"),
                item(null, null, null, "2026-11-06", "3.00"),
                item(null, null, null, "2026-11-07", "2.00")));

    assertThat(ledger.byAsset(FROM, TO))
        .extracting(
            InvestmentIncomeView.Asset::investmentId,
            InvestmentIncomeView.Asset::code,
            InvestmentIncomeView.Asset::amount,
            InvestmentIncomeView.Asset::count)
        .containsExactly(
            tuple(ALFA, "AAAA11", "40.00", 2),
            tuple(null, "ZZZZ11", "20.00", 2),
            tuple(null, null, "5.00", 2));
  }

  @Test
  void participacaoUsaUmaCasaComArredondamentoBancario() {
    ResolvedIncomeLedger ledger =
        new ResolvedIncomeLedger(
            List.of(
                item(null, null, "AAAA11", "2026-11-02", "1.00"),
                item(null, null, "BBBB11", "2026-11-02", "2.00")));

    assertThat(ledger.byAsset(FROM, TO))
        .extracting(InvestmentIncomeView.Asset::sharePercent)
        .containsExactly("66.7", "33.3");
  }

  @Test
  void totalZeroResultaEmParticipacaoZero() {
    ResolvedIncomeLedger ledger =
        new ResolvedIncomeLedger(List.of(item(ALFA, "Alfa", "AAAA11", "2026-11-02", "0.00")));

    assertThat(ledger.byAsset(FROM, TO))
        .extracting(InvestmentIncomeView.Asset::sharePercent)
        .containsExactly("0.0");
  }

  @Test
  void empateDeValorOrdenaPorNomeEDepoisCodigo() {
    ResolvedIncomeLedger ledger =
        new ResolvedIncomeLedger(
            List.of(
                item(UUID.randomUUID(), "Beta", "AAAA11", "2026-11-02", "10.00"),
                item(UUID.randomUUID(), "Alfa", "CCCC11", "2026-11-02", "10.00"),
                item(UUID.randomUUID(), "Alfa", "BBBB11", "2026-11-02", "10.00")));

    assertThat(ledger.byAsset(FROM, TO))
        .extracting(InvestmentIncomeView.Asset::code)
        .containsExactly("BBBB11", "CCCC11", "AAAA11");
  }

  @Test
  void somaDosGruposEhIgualAoTotalESomaPorPosicaoIgnoraSemPosicao() {
    ResolvedIncomeLedger ledger =
        new ResolvedIncomeLedger(
            List.of(
                item(ALFA, "Alfa", "AAAA11", "2026-11-02", "0.10"),
                item(ALFA, "Alfa", "AAAA11", "2020-01-02", "0.20"),
                item(null, null, "ZZZZ11", "2026-11-04", "0.30")));

    BigDecimal groups =
        ledger.byAsset(FROM, TO).stream()
            .map(asset -> new BigDecimal(asset.amount()))
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    assertThat(groups).isEqualByComparingTo("0.40");
    assertThat(ledger.totalByInvestment()).containsOnlyKeys(ALFA);
    assertThat(ledger.totalByInvestment().get(ALFA)).isEqualByComparingTo("0.30");
  }

  private static ResolvedIncomeLedger.Entry item(
      UUID investmentId, String name, String code, String date, String amount) {
    return new ResolvedIncomeLedger.Entry(
        new InvestmentIncomeView.Item(
            null,
            investmentId,
            name,
            code,
            null,
            "OTHER",
            date == null ? null : LocalDate.parse(date),
            amount,
            null,
            "BANK",
            false,
            UUID.randomUUID(),
            null),
        "BRL");
  }
}

package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.support.QueryCountingDataSourceConfig;
import com.deltafinance.support.RecurringTestBase;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import net.ttddyy.dsproxy.QueryCountHolder;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Créditos de rendimento da conta de investimento lidos como proventos. Dados sintéticos. */
@AutoConfigureMockMvc
@Import({RecurringTestBase.ClockConfig.class, QueryCountingDataSourceConfig.class})
class InvestmentBankIncomeIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String DATE = "2026-11-16";
  private static final String NOVEMBER = "?from=2026-11-01&to=2026-11-30";
  private static final String INCOME_CATEGORY = "Proceeds interests and dividends";

  /** Ticker e valor fictício de cada crédito; a soma é {@link #TOTAL}. */
  private static final Map<String, String> CREDITS = credits();

  private static final String TOTAL = "141.40";

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private PluggyRateLimiter rateLimiter;
  @Autowired private SyncJobService syncJobService;
  @Autowired private com.deltafinance.shared.time.Clock clock;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private int syncs;

  @BeforeEach
  void setUp() throws Exception {
    ((com.deltafinance.support.MutableTestClock) clock).setDay("2026-12-04");
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    alice = owner("alice.bankincome", "a");
    bob = owner("bob.bankincome", "b");
  }

  @Test
  void creditosDaContaDeInvestimentoAparecemComoProventos() throws Exception {
    JsonNode income = income(alice, NOVEMBER);

    assertThat(income.path("source").asString()).isEqualTo("BANK");
    assertThat(income.path("total").asString()).isEqualTo(TOTAL);
    assertThat(income.path("items")).hasSize(5);
    for (JsonNode item : income.path("items")) {
      assertThat(item.path("source").asString()).isEqualTo("BANK");
      assertThat(item.path("transactionId").isNull()).isFalse();
      assertThat(item.path("id").isNull()).isTrue();
      assertThat(item.path("editable").asBoolean()).isFalse();
      assertThat(item.path("possibleDuplicate").isNull()).isTrue();
      assertThat(item.path("date").asString()).isEqualTo(DATE);
    }
    assertThat(income.path("byMonth")).hasSize(1);
    assertThat(income.path("byMonth").get(0).path("month").asString()).isEqualTo("2026-11");
    assertThat(income.path("byMonth").get(0).path("count").asInt()).isEqualTo(5);
    assertThat(income.path("byAsset")).hasSize(5);
    BigDecimal grouped = BigDecimal.ZERO;
    for (JsonNode asset : income.path("byAsset")) {
      assertThat(asset.path("count").asInt()).isEqualTo(1);
      grouped = grouped.add(new BigDecimal(asset.path("amount").asString()));
    }
    assertThat(grouped).isEqualByComparingTo(TOTAL);
  }

  @Test
  void creditosInelegiveisNaoAparecem() throws Exception {
    PLUGGY.addAccount("item-a", account("acc-a-plain", "Conta comum", "BRL"));
    PLUGGY.addAccount("item-a", account("acc-a-usd", "Conta dolar", "USD"));
    credit("acc-a-plain", "x-plain", "Rendimento AAAA11", "1.00", "POSTED", INCOME_CATEGORY);
    PLUGGY.addTransaction(
        "acc-a-usd",
        new TransactionFixture(
            "x-usd",
            "acc-a-usd",
            "Rendimento AAAA11",
            "2.00",
            DATE,
            "POSTED",
            INCOME_CATEGORY,
            "USD",
            null));
    credit("acc-a-broker", "x-salary", "Rendimento AAAA11 salario", "3.00", "POSTED", "Salary");
    credit("acc-a-broker", "x-pending", "Rendimento pendente", "4.00", "PENDING", INCOME_CATEGORY);
    List<String> altered =
        List.of("removido", "reembolso", "estorno", "transferencia", "conciliado", "zerado");
    for (String name : altered) {
      credit("acc-a-broker", "x-" + name, "Rendimento " + name, "5.00", "POSTED", INCOME_CATEGORY);
    }
    sync(alice, "item-a");
    mark(alice, "Conta dolar", true);

    set("status", "SOURCE_REMOVED", transactionId(alice, "Rendimento removido"));
    set("type", "REFUND", transactionId(alice, "Rendimento reembolso"));
    set("type", "CHARGEBACK", transactionId(alice, "Rendimento estorno"));
    set("type", "TRANSFER", transactionId(alice, "Rendimento transferencia"));
    set("reconciliation_state", "MATCHED", transactionId(alice, "Rendimento conciliado"));
    alice.patch(
        "/api/v1/transactions/" + transactionId(alice, "Rendimento zerado"),
        Map.of("amount", "0.00"));

    JsonNode income = income(alice, NOVEMBER);

    assertThat(income.path("items")).hasSize(5);
    assertThat(income.path("total").asString()).isEqualTo(TOTAL);
  }

  @Test
  void correcaoDoValorEhRefletidaNaLeituraSeguinte() throws Exception {
    String id = transactionId(alice, "Rendimento AAAA11");
    alice.patch("/api/v1/transactions/" + id, Map.of("amount", "26.00")).andExpect(status().isOk());

    JsonNode income = income(alice, NOVEMBER);

    assertThat(itemByTransaction(income, id).path("amount").asString()).isEqualTo("26.00");
    assertThat(income.path("total").asString()).isEqualTo("142.40");
  }

  @Test
  void titularNaoVeCreditosDeOutroMesmoComTickersIguais() throws Exception {
    List<String> aliceIds = transactionIds(income(alice, NOVEMBER));
    List<String> bobIds = transactionIds(income(bob, NOVEMBER));

    assertThat(aliceIds).hasSize(5);
    assertThat(bobIds).hasSize(5).doesNotContainAnyElementsOf(aliceIds);
    assertThat(income(bob, NOVEMBER).path("total").asString()).isEqualTo(TOTAL);
  }

  @Test
  void periodoExcluiCreditosForaDoIntervalo() throws Exception {
    JsonNode income = income(alice, "?from=2026-11-17&to=2026-11-30");

    assertThat(income.path("items")).isEmpty();
    assertThat(income.path("source").asString()).isEqualTo("UNAVAILABLE");
  }

  @Test
  void pendenteSoApareceDepoisDeEfetivado() throws Exception {
    credit("acc-a-broker", "x-later", "Rendimento depois", "4.00", "PENDING", INCOME_CATEGORY);
    sync(alice, "item-a");
    assertThat(income(alice, NOVEMBER).path("items")).hasSize(5);

    PLUGGY.updateTransactionStatus("acc-a-broker", "x-later", "POSTED");
    sync(alice, "item-a");

    assertThat(income(alice, NOVEMBER).path("items")).hasSize(6);
  }

  @Test
  void instituicaoIndisponivelNaoEscondeOsCreditosArmazenados() throws Exception {
    PLUGGY.failPath("/items/", 500, 10);
    sync(alice, "item-a");

    JsonNode income = income(alice, NOVEMBER);

    assertThat(income.path("items")).hasSize(5);
    assertThat(income.path("total").asString()).isEqualTo(TOTAL);
  }

  @Test
  void atribuiPosicaoCodigoETipo() throws Exception {
    JsonNode income = income(alice, NOVEMBER);

    for (String ticker : CREDITS.keySet()) {
      JsonNode item = itemByCode(income, ticker);
      assertThat(item.path("investmentId").asString()).isEqualTo(holdingId(alice, ticker));
      assertThat(item.path("investmentName").asString()).isEqualTo("FII " + ticker);
      assertThat(item.path("incomeType").asString()).isEqualTo("RENT");
      assertThat(item.path("type").asString()).isEqualTo("EQUITY");
    }
  }

  @Test
  void posicaoDaMesmaConexaoDaContaEhPreferida() throws Exception {
    String own = holdingId(alice, "AAAA11");
    PLUGGY.addItem("item-a2", "Outra corretora", "UPDATED");
    PLUGGY.setInvestmentResources(
        "item-a2",
        List.of(Map.of("resourceId", "r-a2", "type", "VARIABLE_INCOME", "status", "AVAILABLE")));
    PLUGGY.addInvestment("item-a2", investment("inv-a2-AAAA11", "AAAA11"));
    alice.post("/api/v1/connections", Map.of("itemId", "item-a2")).andExpect(status().isCreated());

    assertThat(itemByCode(income(alice, NOVEMBER), "AAAA11").path("investmentId").asString())
        .isEqualTo(own);
  }

  @Test
  void creditoSemTickerOuSemPosicaoEntraNoTotalSemAtribuicao() throws Exception {
    credit("acc-a-broker", "x-generic", "Rendimento", "1.00", "POSTED", INCOME_CATEGORY);
    credit("acc-a-broker", "x-unknown", "Rendimento ZZZZ11", "2.00", "POSTED", INCOME_CATEGORY);
    credit("acc-a-broker", "x-unknown-2", "Credito ZZZZ11", "3.00", "POSTED", INCOME_CATEGORY);
    sync(alice, "item-a");

    JsonNode income = income(alice, NOVEMBER);

    JsonNode generic = itemByTransaction(income, transactionId(alice, "Rendimento"));
    assertThat(generic.path("investmentId").isNull()).isTrue();
    assertThat(generic.path("code").isNull()).isTrue();
    assertThat(generic.path("incomeType").asString()).isEqualTo("OTHER");
    JsonNode unknown = itemByTransaction(income, transactionId(alice, "Rendimento ZZZZ11"));
    assertThat(unknown.path("investmentId").isNull()).isTrue();
    assertThat(unknown.path("code").asString()).isEqualTo("ZZZZ11");
    assertThat(income.path("total").asString()).isEqualTo("147.40");

    List<String> groups = new ArrayList<>();
    for (JsonNode asset : income.path("byAsset")) {
      groups.add(
          (asset.path("code").isNull() ? "-" : asset.path("code").asString())
              + "="
              + asset.path("amount").asString()
              + "/"
              + asset.path("count").asInt()
              + "/"
              + asset.path("sharePercent").asString());
    }
    assertThat(groups)
        .containsExactly(
            "EEEE11=43.10/1/29.2",
            "CCCC11=40.00/1/27.1",
            "AAAA11=25.00/1/17.0",
            "DDDD11=22.20/1/15.1",
            "BBBB11=11.10/1/7.5",
            "ZZZZ11=5.00/2/3.4",
            "-=1.00/1/0.7");
  }

  @Test
  void posicaoDeOutroTitularNuncaRecebeCredito() throws Exception {
    String bobHolding = holdingId(bob, "AAAA11");

    assertThat(income(alice, NOVEMBER).toString()).doesNotContain(bobHolding);
  }

  @Test
  void provedorCompativelSubstituiOCreditoDaConta() throws Exception {
    PLUGGY.addInvestmentTransaction(
        "inv-a-CCCC11", interest("i-cccc", "40.00", "2026-11-14", "Rendimento"));
    sync(alice, "item-a");

    JsonNode income = income(alice, NOVEMBER);

    assertThat(sources(income)).containsOnly("BANK", "PROVIDER");
    assertThat(income.path("items")).hasSize(5);
    assertThat(income.path("source").asString()).isEqualTo("MIXED");
    assertThat(income.path("total").asString()).isEqualTo(TOTAL);
    assertThat(itemByCode(income, "CCCC11").path("source").asString()).isEqualTo("PROVIDER");
  }

  @Test
  void manualCompativelSubstituiOCreditoEVoltaQuandoExcluido() throws Exception {
    String id = createManual("BBBB11", "DIVIDEND", "11.10", "2026-11-20");

    JsonNode income = income(alice, NOVEMBER);
    assertThat(itemByCode(income, "BBBB11").path("source").asString()).isEqualTo("MANUAL");
    assertThat(itemByCode(income, "BBBB11").path("possibleDuplicate").isNull()).isTrue();
    assertThat(income.path("items")).hasSize(5);
    assertThat(income.path("total").asString()).isEqualTo(TOTAL);

    alice.delete("/api/v1/investments/income/" + id).andExpect(status().isNoContent());

    assertThat(itemByCode(income(alice, NOVEMBER), "BBBB11").path("source").asString())
        .isEqualTo("BANK");
  }

  @Test
  void manualDivergenteFicaMarcadoEOsDoisSomam() throws Exception {
    String credit = transactionId(alice, "Rendimento EEEE11");
    String id = createManual("EEEE11", "RENT", "45.00", "2026-11-18");

    JsonNode income = income(alice, NOVEMBER);

    assertThat(income.path("items")).hasSize(6);
    assertThat(income.path("total").asString()).isEqualTo("186.40");
    JsonNode duplicate = null;
    for (JsonNode item : income.path("items")) {
      if (id.equals(item.path("id").asString(null))) {
        duplicate = item.path("possibleDuplicate");
      }
    }
    assertThat(duplicate).isNotNull();
    assertThat(duplicate.path("transactionId").asString()).isEqualTo(credit);
    assertThat(duplicate.path("date").asString()).isEqualTo(DATE);
    assertThat(duplicate.path("amount").asString()).isEqualTo("43.10");
    assertThat(itemByTransaction(income, credit).path("possibleDuplicate").isNull()).isTrue();
  }

  @Test
  void manualJcpBrutoCasaComCreditoLiquido() throws Exception {
    credit("acc-a-broker", "x-jcp", "JCP AAAA11", "85.00", "POSTED", INCOME_CATEGORY);
    sync(alice, "item-a");
    createManual("AAAA11", "JCP", "100.00", "2026-11-12");

    JsonNode income = income(alice, NOVEMBER);

    assertThat(income.toString()).doesNotContain("JCP AAAA11");
    assertThat(income.path("total").asString()).isEqualTo("241.40");
  }

  @Test
  void creditoNaBordaDoPeriodoEhDeduplicadoPorProvedorForaDele() throws Exception {
    PLUGGY.addInvestmentTransaction(
        "inv-a-AAAA11", interest("i-border", "7.00", "2026-11-30", "Rendimento"));
    PLUGGY.addTransaction(
        "acc-a-broker",
        new TransactionFixture(
            "x-border",
            "acc-a-broker",
            "Credito AAAA11",
            "7.00",
            "2026-12-02",
            "POSTED",
            INCOME_CATEGORY));
    sync(alice, "item-a");

    assertThat(income(alice, "?from=2026-12-01&to=2026-12-31").path("items")).isEmpty();
  }

  @Test
  void provedorEManualEquivalentesContinuamAparecendo() throws Exception {
    PLUGGY.addInvestmentTransaction(
        "inv-a-CCCC11", interest("i-cccc", "40.00", "2026-11-14", "Rendimento"));
    sync(alice, "item-a");
    createManual("CCCC11", "RENT", "40.00", "2026-11-14");

    JsonNode income = income(alice, NOVEMBER);

    assertThat(sources(income)).containsOnly("BANK", "PROVIDER", "MANUAL");
    assertThat(income.path("total").asString()).isEqualTo("181.40");
  }

  @Test
  void resumoEPosicaoUsamOMesmoLivro() throws Exception {
    JsonNode overview = get(alice, "/api/v1/investments/overview");
    JsonNode lastYear = income(alice, "?from=2025-12-04&to=2026-12-04");
    assertThat(overview.path("incomeLast12Months").asString())
        .isEqualTo(lastYear.path("total").asString())
        .isEqualTo(TOTAL);
    assertThat(overview.path("incomeSource").asString()).isEqualTo("BANK");

    credit("acc-a-broker", "x-generic", "Rendimento", "1.00", "POSTED", INCOME_CATEGORY);
    sync(alice, "item-a");
    createManual("AAAA11", "RENT", "25.00", DATE);
    createManual("AAAA11", "RENT", "3.00", "2026-10-01");
    String holding = holdingId(alice, "AAAA11");
    alice
        .patch(
            "/api/v1/investments/holdings/" + holding + "/cost-basis",
            Map.of("costBasis", "900.00"))
        .andExpect(status().isNoContent());

    JsonNode detail = get(alice, "/api/v1/investments/holdings/" + holding);
    // O manual substitui o crédito de 25.00; o crédito sem ticker não entra em posição alguma.
    assertThat(detail.path("incomeTotal").asString()).isEqualTo("28.00");
    assertThat(detail.path("estimatedProfit").asString()).isEqualTo("128.00");
    for (JsonNode item : get(alice, "/api/v1/investments/holdings").path("items")) {
      if (holding.equals(item.path("id").asString())) {
        assertThat(item.path("incomeTotal").asString()).isEqualTo("28.00");
      }
    }
    assertThat(
            get(alice, "/api/v1/investments/holdings/" + holdingId(alice, "EEEE11"))
                .path("incomeTotal")
                .asString())
        .isEqualTo("43.10");
  }

  @Test
  void recategorizarOuDesmarcarAContaRemoveOEfeito() throws Exception {
    String salary = null;
    for (JsonNode category : get(alice, "/api/v1/categories").path("items")) {
      if ("Salário".equals(category.path("name").asString(null))) {
        salary = category.path("id").asString();
      }
    }
    assertThat(salary).isNotNull();
    String holding = holdingId(alice, "AAAA11");

    alice
        .patch(
            "/api/v1/transactions/" + transactionId(alice, "Rendimento AAAA11"),
            Map.of("categoryId", salary))
        .andExpect(status().isOk());

    assertThat(income(alice, NOVEMBER).path("total").asString()).isEqualTo("116.40");
    assertThat(get(alice, "/api/v1/investments/holdings/" + holding).path("incomeTotal").asString())
        .isEqualTo("0.00");

    mark(alice, "Corretora", false);

    assertThat(income(alice, NOVEMBER).path("items")).isEmpty();
    assertThat(get(alice, "/api/v1/investments/overview").path("incomeSource").asString())
        .isEqualTo("UNAVAILABLE");
  }

  @Test
  void dashboardContinuaContandoOsCreditosComoReceita() throws Exception {
    createManual("BBBB11", "DIVIDEND", "11.10", DATE);
    createManual("EEEE11", "RENT", "45.00", DATE);

    JsonNode summary = get(alice, "/api/v1/dashboard/summary" + NOVEMBER);
    assertThat(summary.path("income").asString()).isEqualTo(TOTAL);

    List<String> dashboard = new ArrayList<>();
    String cursor = "";
    JsonNode page;
    do {
      page =
          get(alice, "/api/v1/reports/entries" + NOVEMBER + "&direction=INCOME&limit=50" + cursor);
      page.path("items")
          .forEach(entry -> dashboard.add(entry.path("transactionId").asString(null)));
      cursor = "&cursor=" + page.path("nextCursor").asString("");
    } while (page.path("hasMore").asBoolean());

    List<String> bank = new ArrayList<>();
    for (JsonNode item : income(alice, NOVEMBER).path("items")) {
      if ("BANK".equals(item.path("source").asString())) {
        bank.add(item.path("transactionId").asString());
      }
    }
    assertThat(bank).hasSize(4);
    assertThat(dashboard).containsAll(bank);
  }

  @Test
  void volumeDeMilCreditosNaoGeraConsultaPorItem() throws Exception {
    List<String> tickers = List.copyOf(CREDITS.keySet());
    LocalDate first = LocalDate.parse("2024-12-10");
    for (int index = 0; index < 1000; index++) {
      PLUGGY.addTransaction(
          "acc-a-broker",
          new TransactionFixture(
              "volume-" + index,
              "acc-a-broker",
              "Rendimento " + tickers.get(index % tickers.size()),
              "1.00",
              first.plusDays(index % 700).toString(),
              "POSTED",
              INCOME_CATEGORY));
    }
    sync(alice, "item-a");

    mark(alice, "Corretora", false);
    Measure incomeBase = measure("/api/v1/investments/income");
    Measure overviewBase = measure("/api/v1/investments/overview");
    mark(alice, "Corretora", true);
    Measure incomeFull = measure("/api/v1/investments/income");
    Measure overviewFull = measure("/api/v1/investments/overview");
    assertThat(income(alice, "?from=2024-01-01&to=2026-12-04").path("items")).hasSize(1005);

    System.out.printf(
        "SC-007 income %dms/%dq -> %dms/%dq; overview %dms/%dq -> %dms/%dq%n",
        incomeBase.millis(),
        incomeBase.queries(),
        incomeFull.millis(),
        incomeFull.queries(),
        overviewBase.millis(),
        overviewBase.queries(),
        overviewFull.millis(),
        overviewFull.queries());
    // Uma leitura de lançamentos e uma de categorias a mais, independentemente do volume.
    assertThat(incomeFull.queries() - incomeBase.queries()).isLessThanOrEqualTo(3);
    assertThat(overviewFull.queries() - overviewBase.queries()).isLessThanOrEqualTo(3);
  }

  private Measure measure(String path) throws Exception {
    for (int warmUp = 0; warmUp < 5; warmUp++) {
      get(alice, path);
    }
    List<Long> durations = new ArrayList<>();
    for (int run = 0; run < 7; run++) {
      long start = System.nanoTime();
      get(alice, path);
      durations.add((System.nanoTime() - start) / 1_000_000);
    }
    QueryCountHolder.clear();
    get(alice, path);
    Collections.sort(durations);
    return new Measure(durations.get(3), QueryCountHolder.getGrandTotal().getTotal());
  }

  private record Measure(long millis, long queries) {}

  @Test
  void invariantesDoContratoNoLivroMisto() throws Exception {
    PLUGGY.addInvestmentTransaction(
        "inv-a-CCCC11", interest("i-cccc", "40.00", "2026-11-14", "Rendimento"));
    credit("acc-a-broker", "x-generic", "Rendimento", "1.00", "POSTED", INCOME_CATEGORY);
    sync(alice, "item-a");
    createManual("EEEE11", "RENT", "45.00", "2026-11-18");

    JsonNode income = income(alice, NOVEMBER);

    BigDecimal items = BigDecimal.ZERO;
    List<String> ids = new ArrayList<>();
    for (JsonNode item : income.path("items")) {
      items = items.add(new BigDecimal(item.path("amount").asString()));
      if ("BANK".equals(item.path("source").asString())) {
        assertThat(item.path("transactionId").isNull()).isFalse();
        assertThat(item.path("id").isNull()).isTrue();
        assertThat(item.path("editable").asBoolean()).isFalse();
        assertThat(item.path("possibleDuplicate").isNull()).isTrue();
        ids.add(item.path("transactionId").asString());
      } else {
        assertThat(item.path("transactionId").isNull()).isTrue();
      }
      if (!item.path("possibleDuplicate").isNull()) {
        assertThat(item.path("source").asString()).isEqualTo("MANUAL");
      }
    }
    BigDecimal assets = BigDecimal.ZERO;
    int assetCount = 0;
    for (JsonNode asset : income.path("byAsset")) {
      assets = assets.add(new BigDecimal(asset.path("amount").asString()));
      assetCount += asset.path("count").asInt();
    }
    int monthCount = 0;
    for (JsonNode month : income.path("byMonth")) {
      monthCount += month.path("count").asInt();
    }
    assertThat(ids).isNotEmpty().doesNotHaveDuplicates();
    assertThat(items).isEqualByComparingTo(income.path("total").asString());
    assertThat(assets).isEqualByComparingTo(items);
    assertThat(assetCount).isEqualTo(income.path("items").size());
    assertThat(monthCount).isEqualTo(income.path("items").size());
  }

  @Test
  void lancamentoNaoEhProventoManualNemParaOTitularNemParaOutro() throws Exception {
    String credit = transactionId(alice, "Rendimento AAAA11");
    for (AuthTestClient owner : List.of(alice, bob)) {
      owner
          .patch(
              "/api/v1/investments/income/" + credit,
              Map.of(
                  "providerInvestmentId",
                  holdingId(owner, "AAAA11"),
                  "incomeType",
                  "RENT",
                  "incomeDate",
                  DATE,
                  "amount",
                  "1.00"))
          .andExpect(status().isNotFound());
      owner.delete("/api/v1/investments/income/" + credit).andExpect(status().isNotFound());
    }
    bob.get("/api/v1/transactions/" + credit).andExpect(status().isNotFound());
    bob.get("/api/v1/investments/holdings/" + holdingId(alice, "AAAA11"))
        .andExpect(status().isNotFound());
    assertThat(itemByTransaction(income(alice, NOVEMBER), credit).path("amount").asString())
        .isEqualTo("25.00");
  }

  @Test
  void resumoEPosicoesDeUmTitularNaoRefletemCreditosDoOutro() throws Exception {
    credit(
        "acc-a-broker", "x-extra", "Rendimento AAAA11 extra", "500.00", "POSTED", INCOME_CATEGORY);
    sync(alice, "item-a");

    assertThat(get(bob, "/api/v1/investments/overview").path("incomeLast12Months").asString())
        .isEqualTo(TOTAL);
    for (JsonNode holding : get(bob, "/api/v1/investments/holdings").path("items")) {
      assertThat(holding.path("incomeTotal").asString())
          .isEqualTo(CREDITS.get(holding.path("code").asString()));
    }
    assertThat(
            get(bob, "/api/v1/investments/holdings/" + holdingId(bob, "AAAA11"))
                .path("incomeTotal")
                .asString())
        .isEqualTo("25.00");
  }

  // --- fixture -------------------------------------------------------------

  private AuthTestClient owner(String username, String suffix) throws Exception {
    String client = "client-" + suffix;
    String item = "item-" + suffix;
    String account = "acc-" + suffix + "-broker";
    PLUGGY.registerClient(client, "secret-" + suffix);
    PLUGGY.addItem(item, "Corretora", "UPDATED");
    PLUGGY.addAccount(item, account(account, "Corretora", "BRL"));
    PLUGGY.setInvestmentResources(
        item,
        List.of(
            Map.of("resourceId", "r-" + suffix, "type", "VARIABLE_INCOME", "status", "AVAILABLE")));
    CREDITS.forEach(
        (ticker, amount) -> {
          PLUGGY.addInvestment(item, investment("inv-" + suffix + "-" + ticker, ticker));
          credit(
              account,
              suffix + "-" + ticker,
              "Rendimento " + ticker,
              amount,
              "POSTED",
              INCOME_CATEGORY);
        });

    AuthTestClient owner = new AuthTestClient(mockMvc, jsonMapper).csrf();
    owner.register(username, PASSWORD).login(username, PASSWORD);
    owner
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", client, "clientSecret", "secret-" + suffix))
        .andExpect(status().isOk());
    owner.post("/api/v1/connections", Map.of("itemId", item)).andExpect(status().isCreated());
    mark(owner, "Corretora", true);
    return owner;
  }

  private static AccountFixture account(String id, String name, String currency) {
    return new AccountFixture(id, "BANK", "CHECKING_ACCOUNT", name, "0.00", null, currency);
  }

  private static void credit(
      String account, String id, String description, String amount, String state, String category) {
    PLUGGY.addTransaction(
        account, new TransactionFixture(id, account, description, amount, DATE, state, category));
  }

  private static Map<String, Object> investment(String id, String ticker) {
    Map<String, Object> value = new LinkedHashMap<>();
    value.put("id", id);
    value.put("name", "FII " + ticker);
    value.put("code", ticker);
    value.put("type", "EQUITY");
    value.put("subtype", "REAL_ESTATE_FUND");
    value.put("status", "ACTIVE");
    value.put("currencyCode", "BRL");
    value.put("balance", "1000.00");
    value.put("quantity", "10");
    value.put("value", "100.00");
    value.put("amount", "1000.00");
    value.put("date", DATE);
    value.put("updatedAt", "2026-11-27T12:00:00Z");
    return value;
  }

  private static Map<String, String> credits() {
    Map<String, String> values = new LinkedHashMap<>();
    values.put("BBBB11", "11.10");
    values.put("DDDD11", "22.20");
    values.put("EEEE11", "43.10");
    values.put("CCCC11", "40.00");
    values.put("AAAA11", "25.00");
    return values;
  }

  // --- atalhos -------------------------------------------------------------

  private void sync(AuthTestClient owner, String item) throws Exception {
    rateLimiter.reset();
    String connectionId = connectionId(item);
    owner
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "bank-income-" + syncs++);
  }

  /** Cada titular do fixture tem uma conexão por item; o dono sai do sufixo. */
  private String connectionId(String item) throws Exception {
    JsonNode connections = get(item.startsWith("item-b") ? bob : alice, "/api/v1/connections");
    return connections.path("items").get(0).path("id").asString();
  }

  private void mark(AuthTestClient owner, String alias, boolean investment) throws Exception {
    for (JsonNode account : get(owner, "/api/v1/accounts").path("items")) {
      if (alias.equals(account.path("alias").asString())) {
        owner
            .put(
                "/api/v1/accounts/" + account.path("id").asString() + "/investment",
                Map.of("investmentAccount", investment))
            .andExpect(status().isOk());
        return;
      }
    }
    throw new AssertionError("Conta não encontrada: " + alias);
  }

  private String transactionId(AuthTestClient owner, String description) throws Exception {
    for (JsonNode item : get(owner, "/api/v1/transactions?limit=100").path("items")) {
      if (description.equals(item.path("description").asString())) {
        return item.path("id").asString();
      }
    }
    throw new AssertionError("Lançamento não encontrado: " + description);
  }

  private void set(String column, String value, String transactionId) {
    assertThat(
            jdbcTemplate.update(
                "update transaction set " + column + " = ? where id = ?::uuid",
                value,
                transactionId))
        .isOne();
  }

  private JsonNode income(AuthTestClient owner, String query) throws Exception {
    return get(owner, "/api/v1/investments/income" + query);
  }

  private JsonNode get(AuthTestClient owner, String path) throws Exception {
    return jsonMapper.readTree(
        owner.get(path).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  private static JsonNode itemByTransaction(JsonNode income, String transactionId) {
    for (JsonNode item : income.path("items")) {
      if (transactionId.equals(item.path("transactionId").asString())) {
        return item;
      }
    }
    throw new AssertionError("Provento de conta não encontrado: " + transactionId);
  }

  private String holdingId(AuthTestClient owner, String ticker) throws Exception {
    for (JsonNode holding : get(owner, "/api/v1/investments/holdings").path("items")) {
      if (ticker.equals(holding.path("code").asString())) {
        return holding.path("id").asString();
      }
    }
    throw new AssertionError("Posição não encontrada: " + ticker);
  }

  private static JsonNode itemByCode(JsonNode income, String code) {
    for (JsonNode item : income.path("items")) {
      if (code.equals(item.path("code").asString(null))) {
        return item;
      }
    }
    throw new AssertionError("Provento não encontrado: " + code);
  }

  private String createManual(String ticker, String type, String amount, String date)
      throws Exception {
    String body =
        alice
            .post(
                "/api/v1/investments/income",
                Map.of(
                    "providerInvestmentId",
                    holdingId(alice, ticker),
                    "incomeType",
                    type,
                    "incomeDate",
                    date,
                    "amount",
                    amount))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return jsonMapper.readTree(body).path("id").asString();
  }

  private static Map<String, Object> interest(
      String id, String amount, String date, String description) {
    Map<String, Object> value = new LinkedHashMap<>();
    value.put("id", id);
    value.put("type", "INTEREST");
    value.put("movementType", "CREDIT");
    value.put("amount", amount);
    value.put("quantity", "0");
    value.put("value", amount);
    value.put("date", date);
    value.put("tradeDate", date);
    value.put("description", description);
    value.put("expenses", Map.of());
    return value;
  }

  private static List<String> sources(JsonNode income) {
    List<String> values = new ArrayList<>();
    income.path("items").forEach(item -> values.add(item.path("source").asString()));
    return values;
  }

  private static List<String> transactionIds(JsonNode income) {
    List<String> ids = new ArrayList<>();
    income.path("items").forEach(item -> ids.add(item.path("transactionId").asString()));
    return ids;
  }
}

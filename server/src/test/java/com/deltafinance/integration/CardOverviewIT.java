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
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Visão geral separada dos cartões de crédito, com totais e pendências de ciclo (T197). */
@AutoConfigureMockMvc
@org.springframework.context.annotation.Import(CardOverviewIT.FixedClock.class)
class CardOverviewIT extends PostgresTestBase {

  /**
   * Congela o calendário no ciclo iniciado em 06/11/2026.
   *
   * <p>O cenário de fatura vencida anterior + ciclo atual zerado depende dessa janela: a compra
   * pendente de 20/11 pertence ao ciclo corrente e a fatura de 15/10 já venceu.
   */
  @org.springframework.boot.test.context.TestConfiguration
  static class FixedClock {
    @org.springframework.context.annotation.Bean
    @org.springframework.context.annotation.Primary
    com.deltafinance.shared.time.Clock fixedClock() {
      return com.deltafinance.shared.time.Clock.fixed(
          java.time.Instant.parse("2026-11-25T12:00:00Z"),
          java.time.ZoneId.of("America/Sao_Paulo"));
    }
  }

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.cartoes";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-cartoes";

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

  private AuthTestClient alice;
  private String cardWithCycleId;
  private String cardWithoutCycleId;
  private String connectionId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-cartoes", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-cartoes",
        new AccountFixture("acc-bank", "BANK", "CHECKING_ACCOUNT", "Conta Alfa", "1000.00", null));
    PLUGGY.addAccount(
        "item-cartoes",
        new AccountFixture(
            "acc-card",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão Alfa",
            "100.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "5000.00")));
    PLUGGY.addAccount(
        "item-cartoes",
        new AccountFixture(
            "acc-card-no-cycle", "CREDIT", "CREDIT_CARD", "Cartão sem ciclo", "0.00", null));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    connectionId =
        json(alice
                .post("/api/v1/connections", Map.of("itemId", "item-cartoes"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();

    for (JsonNode account : accounts().path("items")) {
      if ("Cartão Alfa".equals(account.path("alias").asString())) {
        cardWithCycleId = account.path("id").asString();
      }
      if ("Cartão sem ciclo".equals(account.path("alias").asString())) {
        cardWithoutCycleId = account.path("id").asString();
      }
    }
    assertThat(cardWithCycleId).isNotBlank();
    assertThat(cardWithoutCycleId).isNotBlank();

    Map<String, Object> purchase = new LinkedHashMap<>();
    purchase.put("accountId", cardWithCycleId);
    purchase.put("type", "DEBIT");
    purchase.put("postedOn", "2026-10-03");
    purchase.put("amount", "100.00");
    purchase.put("description", "Compra no cartão");
    alice.post("/api/v1/transactions", purchase).andExpect(status().isCreated());
  }

  @Test
  void distingueOrigemDoLimiteEConfiguracaoDoCiclo() throws Exception {
    JsonNode imported = item(overview(), cardWithCycleId);
    assertThat(imported.path("creditLimitSource").asString()).isEqualTo("PROVIDER");
    assertThat(imported.path("cycleSource").asString()).isEqualTo("PROVIDER");

    alice
        .put(
            "/api/v1/cards/" + cardWithCycleId + "/profile",
            Map.of("closingDay", 5, "dueDay", 15, "creditLimit", "6000.00"))
        .andExpect(status().isOk());

    JsonNode local = item(overview(), cardWithCycleId);
    assertThat(local.path("creditLimit").asString()).isEqualTo("6000.00");
    assertThat(local.path("creditLimitSource").asString()).isEqualTo("USER");
    // Editar somente o limite conserva o ciclo oficial completo informado pelo provedor.
    assertThat(local.path("cycleSource").asString()).isEqualTo("PROVIDER");

    // Alterar os dias do ciclo transforma a configuração em manual.
    alice
        .put(
            "/api/v1/cards/" + cardWithCycleId + "/profile",
            Map.of("closingDay", 7, "dueDay", 17, "creditLimit", "6000.00"))
        .andExpect(status().isOk());
    assertThat(item(overview(), cardWithCycleId).path("cycleSource").asString()).isEqualTo("USER");

    JsonNode withoutCycle = item(overview(), cardWithoutCycleId);
    assertThat(withoutCycle.path("creditLimitSource").isNull()).isTrue();
    assertThat(withoutCycle.path("cycleSource").isNull()).isTrue();
  }

  @Test
  void limiteConfiguradoLocalmentePrevaleceSobreReimportacao() throws Exception {
    alice
        .put(
            "/api/v1/cards/" + cardWithCycleId + "/profile",
            Map.of("closingDay", 5, "dueDay", 15, "creditLimit", "6000.00"))
        .andExpect(status().isOk());

    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("card-overview", "local-limit-precedence");

    JsonNode local = item(overview(), cardWithCycleId);
    assertThat(local.path("creditLimit").asString()).isEqualTo("6000.00");
    assertThat(local.path("creditLimitSource").asString()).isEqualTo("USER");
  }

  @Test
  void consolidaFaturaLimiteUsoEProximoVencimentoSemMisturarContas() throws Exception {
    JsonNode overview = overview();

    assertThat(overview.has("totalOutstanding")).isFalse();
    assertThat(overview.has("totalUsed")).isFalse();
    assertThat(overview.path("totalLimit").asString()).isEqualTo("5000.00");
    assertThat(overview.path("nextDueDate").asString()).isEqualTo("2026-10-15");
    assertThat(overview.path("items")).hasSize(2);

    JsonNode card = item(overview, cardWithCycleId);
    assertThat(card.path("hasCycle").asBoolean()).isTrue();
    assertThat(card.path("closingDay").asInt()).isEqualTo(5);
    assertThat(card.path("dueDay").asInt()).isEqualTo(15);
    assertThat(card.path("creditLimit").asString()).isEqualTo("5000.00");
    assertThat(card.has("usedAmount")).isFalse();
    assertThat(card.path("usedAmountEstimated").asBoolean()).isTrue();
    assertThat(card.path("lastSyncAt").isNull()).isFalse();
    assertThat(card.has("outstanding")).isFalse();
    assertThat(card.path("invoiceSummary").path("amount").asString()).isEqualTo("100.00");
    assertThat(card.path("utilization").asString()).isEqualTo("2.00");
    assertThat(card.path("nextDueDate").asString()).isEqualTo("2026-10-15");
    assertThat(card.path("currentInvoice").path("total").asString()).isEqualTo("100.00");
    assertThat(card.path("latestInvoice").path("id").asString())
        .isEqualTo(card.path("currentInvoice").path("id").asString());
    assertThat(card.path("currentInvoice").path("closingDate").asString()).isEqualTo("2026-10-05");
    assertThat(card.path("nextDueInvoice").path("dueDate").asString()).isEqualTo("2026-10-15");
    assertThat(card.path("unallocatedCount").asInt()).isZero();

    JsonNode withoutCycle = item(overview, cardWithoutCycleId);
    assertThat(withoutCycle.path("hasCycle").asBoolean()).isFalse();
    assertThat(withoutCycle.path("currentInvoice").isNull()).isTrue();
    assertThat(withoutCycle.path("invoiceSummary").isNull()).isTrue();
    assertThat(withoutCycle.path("unallocatedCount").asInt()).isZero();
  }

  @Test
  void faturaPagaNaoEhUsadaComoFaturaAtualDosIndicadores() throws Exception {
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-next-cycle",
            "acc-card",
            "Compra do próximo ciclo",
            "50.00",
            "2026-10-20",
            "POSTED",
            null));
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("card-overview", "paid-invoice");

    JsonNode invoices =
        json(
            alice
                .get("/api/v1/cards/" + cardWithCycleId + "/invoices")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode latest = invoices.path("items").get(0);
    JsonNode previous = invoices.path("items").get(1);
    assertThat(latest.path("status").asString()).isNotEqualTo("PAID");

    String bankId = null;
    for (JsonNode account : accounts().path("items")) {
      if ("BANK".equals(account.path("type").asString())) {
        bankId = account.path("id").asString();
      }
    }
    assertThat(bankId).isNotBlank();
    alice
        .post(
            "/api/v1/invoices/" + latest.path("id").asString() + "/payments",
            Map.of(
                "paymentAccountId",
                bankId,
                "amount",
                latest.path("total").asString(),
                "paidOn",
                "2026-11-10"))
        .andExpect(status().isCreated());

    JsonNode card = item(overview(), cardWithCycleId);
    assertThat(card.path("currentInvoice").path("id").asString())
        .isEqualTo(previous.path("id").asString());
    assertThat(card.path("nextDueInvoice").path("id").asString())
        .isEqualTo(previous.path("id").asString());
  }

  @Test
  void visaoGeralNaoExpoeCartoesDeOutroUsuario() throws Exception {
    AuthTestClient bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register("bob.cartoes", PASSWORD).login("bob.cartoes", PASSWORD);

    JsonNode overview =
        json(
            bob.get("/api/v1/cards/overview")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    assertThat(overview.path("items")).isEmpty();
    assertThat(overview.path("totalLimit").asString()).isEqualTo("0.00");
  }

  @Test
  void cartaoComMetadadosSemCicloPreservaLimitesEBandeira() throws Exception {
    PLUGGY.addAccount(
        "item-cartoes",
        new AccountFixture(
            "acc-card-metadata",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão metadados",
            "0.00",
            Map.of(
                "creditLimit", "1500.00",
                "availableCreditLimit", "1200.00",
                "brand", "VISA",
                "level", "GOLD")));
    sync("card-metadata");

    String metadataCardId = accountIdByAlias("Cartão metadados");
    JsonNode summary = item(overview(), metadataCardId);
    assertThat(summary.path("hasCycle").asBoolean()).isFalse();
    assertThat(summary.path("closingDay").isNull()).isTrue();
    assertThat(summary.path("dueDay").isNull()).isTrue();
    assertThat(summary.path("cycleSource").isNull()).isTrue();
    assertThat(summary.path("creditLimit").asString()).isEqualTo("1500.00");
    assertThat(summary.path("availableCreditLimit").asString()).isEqualTo("1200.00");
    assertThat(summary.path("creditLimitSource").asString()).isEqualTo("PROVIDER");
    assertThat(summary.path("brand").asString()).isEqualTo("VISA");
    assertThat(summary.path("availableLimit").asString()).isEqualTo("1200.00");
    assertThat(summary.path("currentInvoice").isNull()).isTrue();
    assertThat(summary.path("latestInvoice").isNull()).isTrue();

    JsonNode profile =
        json(alice
                .get("/api/v1/accounts/" + metadataCardId)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("cardProfile");
    assertThat(profile.path("closingDay").isNull()).isTrue();
    assertThat(profile.path("creditLimit").asString()).isEqualTo("1500.00");
    assertThat(profile.path("brand").asString()).isEqualTo("VISA");
    assertThat(
            json(alice
                    .get("/api/v1/cards/" + metadataCardId + "/invoices")
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
                .path("items"))
        .isEmpty();
  }

  @Test
  void proximoVencimentoExigeRestantePositivoDoCicloComprometido() throws Exception {
    // Fatura vencida anterior com R$ 100 e fatura aberta de valor zero no ciclo atual.
    PLUGGY.addTransaction(
        "acc-card",
        new TransactionFixture(
            "tx-pending-zero",
            "acc-card",
            "Compra pendente",
            "50.00",
            "2026-11-20",
            "PENDING",
            null));
    sync("card-open-zero");

    JsonNode card = item(overview(), cardWithCycleId);
    assertThat(card.path("currentInvoice").path("status").asString()).isEqualTo("OPEN");
    // R3: a compra pendente de cartão já compõe a fatura aberta.
    assertThat(card.path("currentInvoice").path("total").asString()).isEqualTo("50.00");
    assertThat(card.path("nextDueInvoice").path("id").asString())
        .isNotEqualTo(card.path("currentInvoice").path("id").asString());
    assertThat(card.path("nextDueInvoice").path("dueDate").asString()).isEqualTo("2026-10-15");
    assertThat(card.path("nextDueDate").asString()).isEqualTo("2026-10-15");
  }

  @Test
  void utilizadoUsaLimiteEDisponivelOficiaisIndependentementeDaFatura() throws Exception {
    PLUGGY.addAccount(
        "item-cartoes",
        new AccountFixture(
            "acc-card-limit",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão limite oficial",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "5000.00",
                "availableCreditLimit", "3800.00")));
    PLUGGY.addTransaction(
        "acc-card-limit",
        new TransactionFixture(
            "tx-limit-purchase",
            "acc-card-limit",
            "Compra limite",
            "700.00",
            "2026-09-03",
            "POSTED",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-limit-purchase", Map.of("billForecastDate", "2026-09"));
    sync("card-official-limit");

    JsonNode card = item(overview(), accountIdByAlias("Cartão limite oficial"));
    assertThat(card.path("creditLimit").asString()).isEqualTo("5000.00");
    assertThat(card.path("availableCreditLimit").asString()).isEqualTo("3800.00");
    assertThat(card.path("usedAmountEstimated").asBoolean()).isFalse();
    assertThat(card.path("utilization").asString()).isEqualTo("24.00");
    assertThat(card.path("currentInvoice").path("total").asString()).isEqualTo("700.00");
  }

  @Test
  void finalEditadoPeloUsuarioSobreviveAoSync() throws Exception {
    alice
        .put(
            "/api/v1/cards/" + cardWithCycleId + "/profile",
            Map.of("closingDay", 5, "dueDay", 15, "last4", "5614"))
        .andExpect(status().isOk());
    PLUGGY.setAccountNumber("acc-card", "000000003940");

    sync("last4-user");

    JsonNode card =
        json(
            alice
                .get("/api/v1/accounts/" + cardWithCycleId)
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(card.path("cardProfile").path("last4").asString()).isEqualTo("5614");
  }

  private void sync(String correlationId) throws Exception {
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("card-overview", correlationId);
  }

  private String accountIdByAlias(String alias) throws Exception {
    for (JsonNode account : accounts().path("items")) {
      if (alias.equals(account.path("alias").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Conta não encontrada: " + alias);
  }

  private JsonNode item(JsonNode overview, String accountId) {
    for (JsonNode item : overview.path("items")) {
      if (accountId.equals(item.path("accountId").asString())) {
        return item;
      }
    }
    throw new AssertionError("Cartão não encontrado: " + accountId);
  }

  @Test
  void totaisDePendentesENaoAlocadasNaoDependemDoLimiteDaListagem() throws Exception {
    List<TransactionFixture> pending = new ArrayList<>();
    for (int index = 0; index < 120; index++) {
      pending.add(
          new TransactionFixture(
              "pending-" + index,
              "acc-card",
              "Pendente " + index,
              "10.00",
              "2026-10-03",
              "PENDING",
              null));
    }
    PLUGGY.setTransactions("acc-card", pending);

    List<TransactionFixture> unallocated = new ArrayList<>();
    for (int index = 0; index < 120; index++) {
      unallocated.add(
          new TransactionFixture(
              "unallocated-" + index,
              "acc-card-no-cycle",
              "Sem ciclo " + index,
              "5.00",
              "2026-10-03",
              "POSTED",
              null));
    }
    PLUGGY.setTransactions("acc-card-no-cycle", unallocated);

    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("card-overview", "attention");

    JsonNode card = item(overview(), cardWithCycleId);
    assertThat(card.path("pendingPurchaseCount").asInt()).isEqualTo(120);
    assertThat(card.path("pendingPurchaseTotal").asString()).isEqualTo("1200.00");

    JsonNode withoutCycle = item(overview(), cardWithoutCycleId);
    assertThat(withoutCycle.path("unallocatedPurchaseCount").asInt()).isEqualTo(120);
    assertThat(withoutCycle.path("unallocatedPurchaseTotal").asString()).isEqualTo("600.00");
    assertThat(withoutCycle.path("unallocatedCreditCount").asInt()).isZero();
    assertThat(withoutCycle.path("unallocatedCreditTotal").asString()).isEqualTo("0.00");
  }

  private JsonNode overview() throws Exception {
    return json(
        alice
            .get("/api/v1/cards/overview")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode accounts() throws Exception {
    return json(
        alice
            .get("/api/v1/accounts")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}

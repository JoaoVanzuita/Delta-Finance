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
import java.math.BigDecimal;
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

/**
 * F27 / R3: compras pendentes de cartão contam no mês, no orçamento e na fatura.
 *
 * <p>Invariante: Início, resumo da lista e orçamento fecham o mesmo valor antes e depois de {@code
 * PENDING→POSTED}, inclusive quando o provedor troca o identificador externo.
 */
@AutoConfigureMockMvc
class PendingCardSpendingIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.pendingspend";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-pendingspend";
  private static final String ITEM = "item-pendingspend";
  private static final String CARD = "acc-pendingspend";
  private static final String RANGE = "from=2026-10-01&to=2026-10-31";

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
  private String cardId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem(ITEM, "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        ITEM,
        new AccountFixture(
            CARD,
            "CREDIT",
            "CREDIT_CARD",
            "Cartão pendente",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "2000.00")));
    PLUGGY.addTransaction(
        CARD,
        new TransactionFixture(
            "tx-pending",
            CARD,
            "Mercado do bairro",
            "100.00",
            "2026-10-01",
            "PENDING",
            "Groceries"));
    PLUGGY.setCreditCardMetadata("tx-pending", Map.of("billForecastDate", "2026-10"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice.post("/api/v1/connections", Map.of("itemId", ITEM)).andExpect(status().isCreated());
    for (JsonNode account : json(get("/api/v1/accounts")).path("items")) {
      if ("Cartão pendente".equals(account.path("alias").asString())) {
        cardId = account.path("id").asString();
      }
    }
    assertThat(cardId).isNotBlank();
  }

  @Test
  void compraPendenteDeCartaoContaNosTresTotaisEOsTresFecham() throws Exception {
    assertThat(statusOfPurchase()).isEqualTo("PENDING");
    assertAllTotals("100.00");
    assertThat(invoiceTotal()).isEqualByComparingTo("100.00");
    assertThat(json(get("/api/v1/dashboard/summary?" + RANGE)).path("pendingCount").asInt())
        .as("a compra de cartão já conta; não é pendência à parte")
        .isZero();
  }

  @Test
  void efetivarMantemOsTotaisIguais() throws Exception {
    PLUGGY.updateTransactionStatus(CARD, "tx-pending", "POSTED");
    sync();

    assertThat(statusOfPurchase()).isEqualTo("POSTED");
    assertAllTotals("100.00");
    assertThat(invoiceTotal()).isEqualByComparingTo("100.00");
  }

  @Test
  void efetivarComNovoIdentificadorExternoNaoDuplicaOGasto() throws Exception {
    PLUGGY.setTransactions(
        CARD,
        List.of(
            new TransactionFixture(
                "tx-posted-new-id",
                CARD,
                "Mercado do bairro",
                "100.00",
                "2026-10-01",
                "POSTED",
                "Groceries")));
    PLUGGY.setCreditCardMetadata("tx-posted-new-id", Map.of("billForecastDate", "2026-10"));
    sync();

    assertAllTotals("100.00");
    assertThat(invoiceTotal()).isEqualByComparingTo("100.00");
  }

  private void assertAllTotals(String expected) throws Exception {
    String dashboard = json(get("/api/v1/dashboard/summary?" + RANGE)).path("expenses").asString();
    String list = json(get("/api/v1/transactions/summary?" + RANGE)).path("expenses").asString();
    String budget =
        json(get("/api/v1/budgets/months/2026-10")).path("general").path("spent").asString();
    assertThat(new BigDecimal(dashboard)).as("Início").isEqualByComparingTo(expected);
    assertThat(new BigDecimal(list)).as("resumo da lista").isEqualByComparingTo(expected);
    assertThat(new BigDecimal(budget)).as("orçamento").isEqualByComparingTo(expected);
  }

  private void sync() throws Exception {
    String connectionId =
        json(get("/api/v1/connections")).path("items").get(0).path("id").asString();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "pending-spend");
  }

  /** Status da compra efetiva mais recente; ignora linhas removidas na origem. */
  private String statusOfPurchase() throws Exception {
    for (JsonNode transaction : json(get("/api/v1/transactions?limit=100")).path("items")) {
      if ("Mercado do bairro".equals(transaction.path("description").asString())) {
        return transaction.path("status").asString();
      }
    }
    throw new AssertionError("Compra não encontrada");
  }

  private BigDecimal invoiceTotal() throws Exception {
    for (JsonNode invoice : json(get("/api/v1/cards/" + cardId + "/invoices")).path("items")) {
      if ("2026-09-06".equals(invoice.path("cycleStart").asString())) {
        return new BigDecimal(invoice.path("total").asString());
      }
    }
    return BigDecimal.ZERO;
  }

  private String get(String path) throws Exception {
    return alice
        .get(path)
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}

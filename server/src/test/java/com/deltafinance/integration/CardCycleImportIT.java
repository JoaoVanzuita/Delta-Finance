package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.BillFixture;
import com.deltafinance.support.PostgresTestBase;
import java.util.LinkedHashMap;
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
 * Importação de cartões: sem creditData o ciclo não é inventado; com dados, o provedor prevalece.
 */
@AutoConfigureMockMvc
class CardCycleImportIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.cardcycle";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-cardcycle";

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
  private String cardWithoutCycleId;
  private String cardWithCycleId;
  private String cardWithBillsId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-cardcycle", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-cardcycle",
        new AccountFixture(
            "acc-no-cycle", "CREDIT", "CREDIT_CARD", "Cartão sem ciclo", "0.00", null));
    PLUGGY.addAccount(
        "item-cardcycle",
        new AccountFixture(
            "acc-with-cycle",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão com ciclo",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-10-10",
                "balanceDueDate", "2026-10-20",
                "creditLimit", "2000.00",
                "availableCreditLimit", "1500.00",
                "brand", "VISA",
                "level", "PLATINUM")));
    PLUGGY.setAccountNumber("acc-with-cycle", "9876");
    PLUGGY.addAccount(
        "item-cardcycle",
        new AccountFixture(
            "acc-with-bills",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão com Bills",
            "0.00",
            Map.of("balanceDueDate", "2026-10-19", "creditLimit", "3000.00")));
    PLUGGY.addBill(
        "acc-with-bills",
        new BillFixture(
            "bill-2026-08",
            "2026-08-12T00:00:00.000Z",
            "2026-08-19T00:00:00.000Z",
            "100.00",
            "10.00"));
    PLUGGY.addBill(
        "acc-with-bills",
        new BillFixture(
            "bill-2026-09",
            "2026-09-12T00:00:00.000Z",
            "2026-09-21T00:00:00.000Z",
            "120.00",
            "12.00"));
    PLUGGY.addBill(
        "acc-with-bills",
        new BillFixture(
            "bill-2026-10",
            "2026-10-12T00:00:00.000Z",
            "2026-10-19T00:00:00.000Z",
            "140.00",
            "14.00"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice
        .post("/api/v1/connections", Map.of("itemId", "item-cardcycle"))
        .andExpect(status().isCreated());

    for (JsonNode account : accounts().path("items")) {
      if ("Cartão sem ciclo".equals(account.path("alias").asString())) {
        cardWithoutCycleId = account.path("id").asString();
        assertThat(account.path("cardProfile").isNull()).isTrue();
      }
      if ("Cartão com ciclo".equals(account.path("alias").asString())) {
        cardWithCycleId = account.path("id").asString();
        assertThat(account.path("cardProfile").path("closingDay").asInt()).isEqualTo(10);
        assertThat(account.path("cardProfile").path("dueDay").asInt()).isEqualTo(20);
        assertThat(account.path("cardProfile").path("creditLimit").asString()).isEqualTo("2000.00");
        assertThat(account.path("cardProfile").path("availableCreditLimit").asString())
            .isEqualTo("1500.00");
        assertThat(account.path("cardProfile").path("brand").asString()).isEqualTo("VISA");
        assertThat(account.path("cardProfile").path("level").asString()).isEqualTo("PLATINUM");
        assertThat(account.path("cardProfile").path("last4").asString()).isEqualTo("9876");
      }
      if ("Cartão com Bills".equals(account.path("alias").asString())) {
        cardWithBillsId = account.path("id").asString();
        assertThat(account.path("cardProfile").path("closingDay").asInt()).isEqualTo(12);
        assertThat(account.path("cardProfile").path("dueDay").asInt()).isEqualTo(19);
        assertThat(account.path("cardProfile").path("creditLimit").asString()).isEqualTo("3000.00");
      }
    }
    assertThat(cardWithoutCycleId).isNotBlank();
    assertThat(cardWithCycleId).isNotBlank();
    assertThat(cardWithBillsId).isNotBlank();
  }

  @Test
  void fechamentoAdiadoDetectadoPelasBills() throws Exception {
    alice
        .put(
            "/api/v1/cards/" + cardWithoutCycleId + "/profile",
            Map.of("closingDay", 1, "dueDay", 10))
        .andExpect(status().isOk());
    String[][] bills = {{"09-01", "09-10"}, {"10-01", "10-12"}, {"11-03", "11-10"}};
    for (String[] bill : bills) {
      PLUGGY.addBill(
          "acc-no-cycle",
          new BillFixture(
              "shift-" + bill[0],
              "2026-" + bill[0] + "T00:00:00.000Z",
              "2026-" + bill[1] + "T00:00:00.000Z",
              "10.00",
              "1.00"));
    }
    sync();
    purchase(cardWithoutCycleId, "2026-05-02");
    purchase(cardWithoutCycleId, "2026-08-02");

    assertThat(cycleEnds(cardWithoutCycleId)).contains("2026-05-04", "2026-08-03");
  }

  @Test
  void cartaoSemAdiamentoMantemDiaFixo() throws Exception {
    sync();
    purchase(cardWithBillsId, "2026-05-11");

    assertThat(cycleEnds(cardWithBillsId)).contains("2026-05-12");
  }

  private void sync() throws Exception {
    String connectionId =
        jsonMapper
            .readTree(
                alice
                    .get("/api/v1/connections")
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
            .path("items")
            .get(0)
            .path("id")
            .asString();
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("card-cycle", "card-cycle");
  }

  private void purchase(String cardId, String postedOn) throws Exception {
    alice
        .post(
            "/api/v1/transactions",
            Map.of(
                "accountId",
                cardId,
                "type",
                "DEBIT",
                "postedOn",
                postedOn,
                "amount",
                "10.00",
                "description",
                "Compra " + postedOn))
        .andExpect(status().isCreated());
  }

  private java.util.List<String> cycleEnds(String cardId) throws Exception {
    java.util.List<String> ends = new java.util.ArrayList<>();
    for (JsonNode invoice : invoices(cardId).path("items")) {
      ends.add(invoice.path("cycleEnd").asString());
    }
    return ends;
  }

  @Test
  void cartaoSemCreditDataFicaSemCicloENaoGeraFaturasAteConfigurar() throws Exception {
    Map<String, Object> transaction = new LinkedHashMap<>();
    transaction.put("accountId", cardWithoutCycleId);
    transaction.put("type", "DEBIT");
    transaction.put("postedOn", "2026-10-03");
    transaction.put("amount", "40.00");
    transaction.put("description", "Compra sem ciclo");
    alice.post("/api/v1/transactions", transaction).andExpect(status().isCreated());

    assertThat(invoices(cardWithoutCycleId).path("items")).isEmpty();
    JsonNode listed = transactions(cardWithoutCycleId);
    assertThat(listed.path("items")).hasSize(1);
    assertThat(listed.path("items").get(0).path("invoiceId").isNull()).isTrue();

    alice
        .put(
            "/api/v1/cards/" + cardWithoutCycleId + "/profile",
            Map.of("closingDay", 5, "dueDay", 15, "creditLimit", "1000.00"))
        .andExpect(status().isOk());

    JsonNode invoices = invoices(cardWithoutCycleId);
    assertThat(invoices.path("items")).hasSize(1);
    assertThat(invoices.path("items").get(0).path("total").asString()).isEqualTo("40.00");
  }

  @Test
  void cartaoSemBalanceCloseDateUsaBillsParaInferirCicloEOrganizarCompras() throws Exception {
    Map<String, Object> transaction = new LinkedHashMap<>();
    transaction.put("accountId", cardWithBillsId);
    transaction.put("type", "DEBIT");
    transaction.put("postedOn", "2026-10-10");
    transaction.put("amount", "50.00");
    transaction.put("description", "Compra no ciclo inferido");
    alice.post("/api/v1/transactions", transaction).andExpect(status().isCreated());

    JsonNode invoices = invoices(cardWithBillsId);
    JsonNode localInvoice = null;
    int officialOnly = 0;
    for (JsonNode invoice : invoices.path("items")) {
      if ("LOCAL".equals(invoice.path("source").asString())) {
        localInvoice = invoice;
      } else if (invoice.path("officialOnly").asBoolean()) {
        officialOnly++;
      }
    }
    assertThat(localInvoice).isNotNull();
    assertThat(localInvoice.path("closingDate").asString()).isEqualTo("2026-10-12");
    assertThat(localInvoice.path("dueDate").asString()).isEqualTo("2026-10-19");
    // O total exibido é o da Bill do ciclo; a soma das compras fica na divergência.
    assertThat(localInvoice.path("total").asString()).isEqualTo("140.00");
    assertThat(localInvoice.path("totalSource").asString()).isEqualTo("PROVIDER_BILL");
    // Bills sem fatura local continuam no histórico, sem criar compras.
    assertThat(officialOnly).isEqualTo(2);
  }

  @Test
  void editarSomenteLimiteConservaCicloOficialCompleto() throws Exception {
    alice
        .put(
            "/api/v1/cards/" + cardWithCycleId + "/profile",
            Map.of("closingDay", 10, "dueDay", 20, "creditLimit", "6000.00"))
        .andExpect(status().isOk());

    JsonNode preserved = cardProfile(cardWithCycleId);
    assertThat(preserved.path("creditLimit").asString()).isEqualTo("6000.00");
    assertThat(preserved.path("creditLimitSource").asString()).isEqualTo("USER");
    assertThat(preserved.path("cycleSource").asString()).isEqualTo("PROVIDER");
    assertThat(preserved.path("closingDay").asInt()).isEqualTo(10);
    assertThat(preserved.path("dueDay").asInt()).isEqualTo(20);

    alice
        .put(
            "/api/v1/cards/" + cardWithCycleId + "/profile",
            Map.of("closingDay", 7, "dueDay", 17, "creditLimit", "6000.00"))
        .andExpect(status().isOk());
    assertThat(cardProfile(cardWithCycleId).path("cycleSource").asString()).isEqualTo("USER");
  }

  private JsonNode cardProfile(String accountId) throws Exception {
    for (JsonNode account : accounts().path("items")) {
      if (accountId.equals(account.path("id").asString())) {
        return account.path("cardProfile");
      }
    }
    throw new AssertionError("Cartão não encontrado no overview: " + accountId);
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

  private JsonNode transactions(String accountId) throws Exception {
    return json(
        alice
            .get("/api/v1/transactions?limit=100&accountId=" + accountId)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode invoices(String cardAccountId) throws Exception {
    return json(
        alice
            .get("/api/v1/cards/" + cardAccountId + "/invoices")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}

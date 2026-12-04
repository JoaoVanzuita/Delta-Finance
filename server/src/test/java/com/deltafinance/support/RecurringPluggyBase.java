package com.deltafinance.support;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

/** Importação real da aplicação contra a origem sintética. */
public abstract class RecurringPluggyBase extends RecurringTestBase {

  // Compartilhado pelas suítes que reutilizam o contexto: encerra junto com a JVM.
  protected static final PluggyStub PLUGGY = new PluggyStub();

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
  }

  @Autowired private SyncJobService syncJobService;
  @Autowired private PluggyRateLimiter rateLimiter;

  @BeforeEach
  void pluggy() throws Exception {
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient("client-previsoes", "secret-previsoes");
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", "client-previsoes", "clientSecret", "secret-previsoes"))
        .andExpect(status().isOk());
  }

  protected void stubAccount(String itemId, String externalId, String type) {
    addItem(itemId);
    PLUGGY.addAccount(
        itemId,
        new AccountFixture(
            externalId,
            type,
            "CREDIT".equals(type) ? "CREDIT_CARD" : "CHECKING_ACCOUNT",
            "Conta " + externalId,
            "1000.00",
            null));
  }

  /** O relógio dos cenários está adiante do real: o consentimento precisa alcançá-lo. */
  protected void addItem(String itemId) {
    PLUGGY.addItem(itemId, "Banco Sintético", "UPDATED");
    PLUGGY.setItemConsentExpiresAt(itemId, java.time.Instant.parse("2029-01-01T00:00:00Z"));
  }

  protected void stubTransaction(
      String account, String id, String description, String amount, String day, String status) {
    PLUGGY.addTransaction(
        account, new TransactionFixture(id, account, description, amount, day, status, null));
  }

  /** Substitui o lançamento na origem; a próxima sincronização aplica a mudança. */
  protected void replace(
      String account, String id, String description, String amount, String day, String status) {
    PLUGGY.removeTransaction(account, id);
    stubTransaction(account, id, description, amount, day, status);
  }

  protected String connect(String itemId) throws Exception {
    return json(alice.post("/api/v1/connections", Map.of("itemId", itemId)), 201)
        .path("id")
        .asString();
  }

  protected void sync(String connectionId) throws Exception {
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "previsoes");
  }

  protected String importedAccount(String type) throws Exception {
    for (JsonNode account : ok(alice.get("/api/v1/accounts")).path("items")) {
      if (type.equals(account.path("type").asString())) {
        return account.path("id").asString();
      }
    }
    throw new AssertionError("Sem conta importada " + type);
  }

  protected String importedTransaction(String description) throws Exception {
    for (JsonNode item : ok(alice.get("/api/v1/transactions?limit=100")).path("items")) {
      if (description.equals(item.path("description").asString())) {
        return item.path("id").asString();
      }
    }
    throw new AssertionError("Sem lançamento " + description);
  }
}

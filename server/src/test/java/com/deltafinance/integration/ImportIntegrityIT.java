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

/** Integridade da importação: identidade, dados obrigatórios e reembolsos (C05–C07). */
@AutoConfigureMockMvc
class ImportIntegrityIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.import.integrity";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-import-integrity";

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
  @Autowired private SyncJobService syncJobService;
  @Autowired private PluggyRateLimiter rateLimiter;

  private AuthTestClient alice;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
  }

  @Test
  void duasComprasIdenticasComIdsDiferentesNaoSaoFundidas() throws Exception {
    addItem("item-c05", "acc-c05", "BANK", "Conta C05", "1000.00");
    PLUGGY.addTransaction(
        "acc-c05",
        new TransactionFixture(
            "tx-c05-a", "acc-c05", "Café", "-10.00", "2026-10-20", "POSTED", "Alimentação"));
    PLUGGY.addTransaction(
        "acc-c05",
        new TransactionFixture(
            "tx-c05-b", "acc-c05", "Café", "-10.00", "2026-10-20", "POSTED", "Alimentação"));

    String connectionId = connect("item-c05");
    assertThat(transactionsMatching("Café")).isEqualTo(2);

    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "c05");
    assertThat(transactionsMatching("Café")).isEqualTo(2);
  }

  @Test
  void espelhoDoCofrinhoEDescartado() throws Exception {
    addItem("item-mp", "acc-mp", "BANK", "Conta MP", "1000.00");
    reserve("tx-mirror", "5000.00", "Dinheiro reservado");
    reserve("tx-real", "-5000.00", "Dinheiro reservado Cofrinho Vai Brasil");

    connect("item-mp");

    assertThat(transactions().path("items")).hasSize(1);
    assertThat(transactionsMatching("Dinheiro reservado Cofrinho Vai Brasil")).isEqualTo(1);
  }

  @Test
  void reservaEfetivaNaoSomeComContrapartidaPendenteOuEmOutraMoeda() throws Exception {
    addItem("item-mp", "acc-mp", "BANK", "Conta MP", "1000.00");
    reserve("tx-mirror", "5000.00", "Dinheiro reservado");
    PLUGGY.addTransaction(
        "acc-mp",
        new TransactionFixture(
            "tx-pendente",
            "acc-mp",
            "Dinheiro reservado Cofrinho A",
            "-5000.00",
            "2026-10-20",
            "PENDING",
            null));
    PLUGGY.addTransaction(
        "acc-mp",
        new TransactionFixture(
            "tx-usd",
            "acc-mp",
            "Dinheiro reservado Cofrinho B",
            "-5000.00",
            "2026-10-20",
            "POSTED",
            null,
            "USD",
            null));
    connect("item-mp");
    assertThat(transactionsMatching("Dinheiro reservado")).isEqualTo(1);
  }

  @Test
  void espelhoEmSyncPosteriorEDescartado() throws Exception {
    addItem("item-mp", "acc-mp", "BANK", "Conta MP", "1000.00");
    reserve("tx-real", "-5000.00", "Dinheiro reservado Cofrinho Vai Brasil");
    String connectionId = connect("item-mp");

    reserve("tx-mirror", "5000.00", "Dinheiro reservado");
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "mirror");

    assertThat(transactions().path("items")).hasSize(1);
  }

  @Test
  void rendimentosDoCofrinhoSaoMantidos() throws Exception {
    addItem("item-mp", "acc-mp", "BANK", "Conta MP", "1000.00");
    reserve("tx-rend", "3.88", "Rendimentos");

    connect("item-mp");

    assertThat(transactionsMatching("Rendimentos")).isEqualTo(1);
  }

  @Test
  void reservaSemContrapartidaEMantida() throws Exception {
    addItem("item-mp", "acc-mp", "BANK", "Conta MP", "1000.00");
    reserve("tx-solo", "-200.00", "Dinheiro retirado");

    connect("item-mp");

    assertThat(transactionsMatching("Dinheiro retirado")).isEqualTo(1);
  }

  private void reserve(String id, String amount, String description) {
    PLUGGY.addTransaction(
        "acc-mp",
        new TransactionFixture(id, "acc-mp", description, amount, "2026-10-20", "POSTED", null));
  }

  @Test
  void transacaoSemValorOuDataEhDescartadaComDiagnostico() throws Exception {
    addItem("item-c06", "acc-c06", "BANK", "Conta C06", "1000.00");
    PLUGGY.addTransaction(
        "acc-c06",
        new TransactionFixture(
            "tx-sem-valor", "acc-c06", "Sem valor", null, "2026-10-20", "POSTED", null));
    PLUGGY.addTransaction(
        "acc-c06",
        new TransactionFixture(
            "tx-sem-data", "acc-c06", "Sem data", "-5.00", null, "POSTED", null));

    connect("item-c06");

    JsonNode transactions = transactions();
    assertThat(transactions.toString()).doesNotContain("Sem valor").doesNotContain("Sem data");

    JsonNode latest = syncRuns().path("items").get(0);
    assertThat(latest.path("status").asString()).isEqualTo("PARTIAL");
    assertThat(latest.path("readCount").asInt()).isEqualTo(2);
    assertThat(latest.path("failedCount").asInt()).isEqualTo(2);
    assertThat(latest.path("errorCode").asString()).isEqualTo("IMPORT_MISSING_FIELDS");
  }

  @Test
  void tipoDeContaDesconhecidoFicaUnknownEForaDoSaldo() throws Exception {
    addItem("item-unknown", "acc-unknown", "INVESTMENT", "Investimento", "100.00");

    connect("item-unknown");

    JsonNode account = accounts().path("items").get(0);
    assertThat(account.path("type").asString()).isEqualTo("UNKNOWN");
    assertThat(account.path("currentBalance").asString()).isEqualTo("100.00");

    JsonNode summary =
        json(
            alice
                .get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(summary.path("currentBalance").asString()).isEqualTo("0.00");
  }

  @Test
  void reembolsoAmbigouOuComDescricaoIncompativelNaoVinculaNemReduzDespesa() throws Exception {
    addItem("item-c07", "acc-c07", "BANK", "Conta C07", "1000.00");
    PLUGGY.addTransaction(
        "acc-c07",
        new TransactionFixture(
            "tx-c07-a", "acc-c07", "Mercado", "-50.00", "2026-10-01", "POSTED", "Mercado"));
    PLUGGY.addTransaction(
        "acc-c07",
        new TransactionFixture(
            "tx-c07-b", "acc-c07", "Mercado", "-50.00", "2026-10-01", "POSTED", "Mercado"));
    PLUGGY.addTransaction(
        "acc-c07",
        new TransactionFixture(
            "tx-c07-c", "acc-c07", "Padaria", "-20.00", "2026-10-02", "POSTED", "Alimentação"));
    PLUGGY.addTransaction(
        "acc-c07",
        new TransactionFixture(
            "tx-c07-refund-ambiguous",
            "acc-c07",
            "Reembolso Mercado",
            "50.00",
            "2026-10-03",
            "POSTED",
            "Mercado"));
    PLUGGY.addTransaction(
        "acc-c07",
        new TransactionFixture(
            "tx-c07-refund-mismatch",
            "acc-c07",
            "Estorno Farmácia",
            "20.00",
            "2026-10-03",
            "POSTED",
            "Alimentação"));

    connect("item-c07");

    JsonNode transactions = transactions();
    assertThat(find(transactions, "Reembolso Mercado").path("relatedTransactionId").isNull())
        .isTrue();
    assertThat(find(transactions, "Estorno Farmácia").path("relatedTransactionId").isNull())
        .isTrue();

    JsonNode summary =
        json(
            alice
                .get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(summary.path("income").asString()).isEqualTo("0.00");
    assertThat(summary.path("expenses").asString()).isEqualTo("120.00");
  }

  @Test
  void reembolsoImportadoAntesDaDespesaOriginalEhVinculadoNoMesmoLote() throws Exception {
    addItem("item-c08", "acc-c08", "BANK", "Conta C08", "1000.00");
    // A ordem reflete o provedor entregando o reembolso antes da compra correspondente.
    PLUGGY.addTransaction(
        "acc-c08",
        new TransactionFixture(
            "tx-c08-refund",
            "acc-c08",
            "Estorno Mercado",
            "30.00",
            "2026-10-20",
            "POSTED",
            "Mercado"));
    PLUGGY.addTransaction(
        "acc-c08",
        new TransactionFixture(
            "tx-c08-purchase", "acc-c08", "Mercado", "-50.00", "2026-10-10", "POSTED", "Mercado"));

    connect("item-c08");

    JsonNode transactions = transactions();
    JsonNode purchase = find(transactions, "Mercado");
    JsonNode refund = find(transactions, "Estorno Mercado");
    assertThat(refund.path("relatedTransactionId").asString())
        .isEqualTo(purchase.path("id").asString());

    JsonNode summary =
        json(
            alice
                .get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(summary.path("expenses").asString()).isEqualTo("20.00");
  }

  @Test
  void transacaoSemDescricaoNaoFalhaImportacaoNemPrendeBackfill() throws Exception {
    addItem("item-c10", "acc-c10", "BANK", "Conta C10", "1000.00");
    PLUGGY.addTransaction(
        "acc-c10",
        new TransactionFixture("tx-c10", "acc-c10", "", "-5.00", "2026-10-20", "POSTED", null));

    connect("item-c10");

    JsonNode transactions = transactions();
    assertThat(transactions.path("items")).hasSize(1);
    assertThat(transactions.path("items").get(0).path("description").asString()).isEmpty();
    assertThat(syncRuns().path("items").get(0).path("status").asString()).isEqualTo("SUCCESS");
  }

  @Test
  void reembolsoVinculadoEmLoteHerdAProvenienciaDaCategoria() throws Exception {
    addItem("item-c09", "acc-c09", "BANK", "Conta C09", "1000.00");
    String connectionId = connect("item-c09");
    String categoryId = createCategory("Categoria reembolso");
    String ruleId = createRule("Regra compra original", "PHRASE", "compra original", categoryId);

    PLUGGY.addTransaction(
        "acc-c09",
        new TransactionFixture(
            "tx-c09-refund",
            "acc-c09",
            "Estorno Mercado",
            "30.00",
            "2026-10-20",
            "POSTED",
            "Mercado"));
    PLUGGY.addTransaction(
        "acc-c09",
        new TransactionFixture(
            "tx-c09-purchase",
            "acc-c09",
            "Mercado Compra Original",
            "-50.00",
            "2026-10-10",
            "POSTED",
            "Mercado"));
    alice
        .post("/api/v1/connections/" + connectionId + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("worker", "c09");

    JsonNode purchase = find(transactions(), "Mercado Compra Original");
    JsonNode refund = find(transactions(), "Estorno Mercado");
    assertThat(purchase.path("categorySource").asString()).isEqualTo("USER_RULE");
    assertThat(refund.path("relatedTransactionId").asString())
        .isEqualTo(purchase.path("id").asString());
    assertThat(refund.path("categoryId").asString()).isEqualTo(categoryId);
    assertThat(refund.path("categorySource").asString()).isEqualTo("USER_RULE");
    assertThat(refund.path("categoryRuleId").asString()).isEqualTo(ruleId);
  }

  @Test
  void importacaoEntraNaBuscaAntesDeQualquerBackfill() throws Exception {
    addItem("item-search", "acc-search", "BANK", "Conta Busca", "1000.00");
    PLUGGY.addTransaction(
        "acc-search",
        new TransactionFixture(
            "tx-search",
            "acc-search",
            "Livraria Horizonte",
            "-42.00",
            "2026-10-20",
            "POSTED",
            null));

    connect("item-search");

    // A importação inicial indexa a descrição efetiva imediatamente, sem esperar o backfill.
    JsonNode search =
        json(
            alice
                .get("/api/v1/transactions?q=horizonte")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(search.path("items")).hasSize(1);
    assertThat(search.path("items").get(0).path("description").asString())
        .isEqualTo("Livraria Horizonte");

    // FULL só pode ser exposto quando a contagem conferida bate com o total.
    JsonNode coverage = search.path("coverage");
    if (coverage != null && !coverage.isNull()) {
      String status = coverage.path("status").asString();
      assertThat(status).isIn("UNKNOWN", "PARTIAL", "FULL");
      if ("FULL".equals(status)) {
        assertThat(coverage.path("indexedCount").asLong())
            .isEqualTo(coverage.path("totalCount").asLong());
      }
    }
  }

  private void addItem(String itemId, String accountId, String type, String alias, String balance) {
    PLUGGY.addItem(itemId, "Banco Teste", "UPDATED");
    PLUGGY.addAccount(
        itemId, new AccountFixture(accountId, type, "CHECKING_ACCOUNT", alias, balance, null));
  }

  private String createCategory(String name) throws Exception {
    return json(alice
            .post("/api/v1/categories", Map.of("name", name, "kind", "EXPENSE"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createRule(String name, String matcherKind, String matcherValue, String categoryId)
      throws Exception {
    Map<String, Object> body = new java.util.LinkedHashMap<>();
    body.put("name", name);
    body.put("matcherKind", matcherKind);
    body.put("matcherValue", matcherValue);
    body.put("categoryId", categoryId);
    body.put("priority", 500);
    return json(alice
            .post("/api/v1/categorization-rules", body)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String connect(String itemId) throws Exception {
    String body =
        alice
            .post("/api/v1/connections", Map.of("itemId", itemId))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return jsonMapper.readTree(body).path("id").asString();
  }

  private int transactionsMatching(String description) throws Exception {
    int count = 0;
    for (JsonNode item : transactions().path("items")) {
      if (description.equals(item.path("description").asString())) {
        count++;
      }
    }
    return count;
  }

  private JsonNode find(JsonNode transactions, String description) {
    for (JsonNode item : transactions.path("items")) {
      if (description.equals(item.path("description").asString())) {
        return item;
      }
    }
    throw new AssertionError("Transação não encontrada: " + description);
  }

  private JsonNode transactions() throws Exception {
    return json(
        alice
            .get("/api/v1/transactions?limit=100")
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

  private JsonNode syncRuns() throws Exception {
    return json(
        alice
            .get("/api/v1/sync/runs")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}

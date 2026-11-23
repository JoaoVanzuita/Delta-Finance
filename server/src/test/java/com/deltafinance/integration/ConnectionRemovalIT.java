package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.util.Map;
import java.util.UUID;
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
 * Remoção de conexão duplicada.
 *
 * <p>Duas autorizações distintas podem expor a mesma conta bancária. A remoção padrão desativa a
 * conexão e tira suas contas dos saldos correntes; a remoção explícita apaga as contas e transações
 * importadas por ela, sem tocar nas demais conexões, contas manuais ou categorias.
 */
@AutoConfigureMockMvc
class ConnectionRemovalIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.remocao";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-remocao";

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
    registry.add("delta.pluggy.connection-limit", () -> 2);
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private PluggyRateLimiter rateLimiter;
  @Autowired private EncryptedValueReader encryptedValueReader;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private UUID aliceId;
  private String firstConnectionId;
  private String secondConnectionId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.registerClient("client-bob-remocao", "secret-bob");
    PLUGGY.addItem("item-remocao-a", "Banco Alfa", "UPDATED");
    PLUGGY.addItem("item-remocao-b", "Banco Alfa", "UPDATED");
    // A mesma conta aparece nas duas autorizações, reproduzindo o saldo duplicado.
    PLUGGY.addAccount(
        "item-remocao-a",
        new AccountFixture(
            "acc-remocao", "BANK", "CHECKING_ACCOUNT", "Conta Dup", "1000.00", null));
    PLUGGY.addAccount(
        "item-remocao-b",
        new AccountFixture(
            "acc-remocao", "BANK", "CHECKING_ACCOUNT", "Conta Dup", "1000.00", null));
    PLUGGY.addTransaction(
        "acc-remocao",
        new TransactionFixture(
            "tx-remocao", "acc-remocao", "Mercado", "-25.00", "2026-10-20", "POSTED", "Mercado"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    aliceId =
        UUID.fromString(
            json(alice
                    .get("/api/v1/auth/me")
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString())
                .path("id")
                .asString());
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register("bob.remocao", PASSWORD).login("bob.remocao", PASSWORD);
    bob.put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", "client-bob-remocao", "clientSecret", "secret-bob"))
        .andExpect(status().isOk());
    firstConnectionId = addConnection("item-remocao-a");
    secondConnectionId = addConnection("item-remocao-b");
  }

  @Test
  void desativarConexaoTiraAsContasDosSaldosEPreservaHistorico() throws Exception {
    assertThat(accountCount()).isEqualTo(2);
    assertThat(currentBalance()).isEqualTo("2000.00");

    alice.delete("/api/v1/connections/" + firstConnectionId).andExpect(status().isNoContent());

    assertThat(connectionStatus(firstConnectionId)).isEqualTo("ITEM_UNAVAILABLE");
    assertThat(accountStatus(firstConnectionId)).isEqualTo("UNAVAILABLE");
    assertThat(accountStatus(secondConnectionId)).isEqualTo("ACTIVE");
    assertThat(accountCount()).isEqualTo(2);
    assertThat(currentBalance()).isEqualTo("1000.00");
  }

  @Test
  void excluirConexaoApagaSomenteOsDadosImportadosPorEla() throws Exception {
    alice
        .delete("/api/v1/connections/" + firstConnectionId + "?deleteHistory=true")
        .andExpect(status().isNoContent());

    assertThat(connectionStatus(firstConnectionId)).isNull();
    assertThat(accountCount()).isEqualTo(1);
    assertThat(accountCountByConnection(firstConnectionId)).isZero();
    assertThat(accountCountByConnection(secondConnectionId)).isEqualTo(1);
    assertThat(currentBalance()).isEqualTo("1000.00");

    JsonNode connections =
        json(
            alice
                .get("/api/v1/connections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(connections.path("items")).hasSize(1);
  }

  @Test
  void excluirArquivaNotasComoMetadadosHistoricosSemExporItemOuSegredo() throws Exception {
    UUID transactionId =
        jdbcTemplate.queryForObject(
            """
            select t.id from transaction t
              join financial_account a on a.id = t.account_id and a.user_id = t.user_id
             where t.user_id = ? and a.connection_id = ?
             limit 1
            """,
            UUID.class,
            aliceId,
            UUID.fromString(firstConnectionId));

    String categoryId =
        json(alice
                .post(
                    "/api/v1/categories", Map.of("name", "Categoria Histórica", "kind", "EXPENSE"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    alice
        .patch(
            "/api/v1/transactions/" + transactionId,
            Map.of("notes", "Nota histórica preservada", "categoryId", categoryId))
        .andExpect(status().isOk());

    alice
        .delete("/api/v1/connections/" + firstConnectionId + "?deleteHistory=true")
        .andExpect(status().isNoContent());

    assertThat(connectionStatus(firstConnectionId)).isNull();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from connection_deletion_metadata where user_id = ?",
                Integer.class,
                aliceId))
        .isEqualTo(1);

    UUID metadataId =
        jdbcTemplate.queryForObject(
            "select id from connection_deletion_metadata where user_id = ?", UUID.class, aliceId);
    byte[] notesEnc =
        jdbcTemplate.queryForObject(
            "select notes_enc from connection_deletion_metadata where id = ?",
            byte[].class,
            metadataId);
    assertThat(
            encryptedValueReader.read(
                aliceId, "connection_deletion_metadata", "notes", metadataId, notesEnc))
        .isEqualTo("Nota histórica preservada");
    byte[] categoryEnc =
        jdbcTemplate.queryForObject(
            "select category_name_enc from connection_deletion_metadata where id = ?",
            byte[].class,
            metadataId);
    assertThat(
            encryptedValueReader.read(
                aliceId, "connection_deletion_metadata", "category_name", metadataId, categoryEnc))
        .isEqualTo("Categoria Histórica");

    // Metadados históricos não recompõem saldos; a outra conexão continua ativa.
    assertThat(currentBalance()).isEqualTo("1000.00");
  }

  @Test
  void conexaoDesativadaLiberaVagaNoLimiteDoConector() throws Exception {
    PLUGGY.addItem("item-remocao-c", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-remocao-c",
        new AccountFixture("acc-remocao-c", "BANK", "CHECKING_ACCOUNT", "Conta C", "10.00", null));

    alice.delete("/api/v1/connections/" + firstConnectionId).andExpect(status().isNoContent());

    String thirdConnectionId = addConnection("item-remocao-c");
    assertThat(thirdConnectionId).isNotBlank();
    assertThat(connectionStatus(thirdConnectionId)).isNotNull();
  }

  @Test
  void administracaoDeOutroTitularRetorna404SemRevelarExistencia() throws Exception {
    UUID connectionId = UUID.fromString(firstConnectionId);

    bob.delete("/api/v1/connections/" + connectionId + "?deleteHistory=true")
        .andExpect(status().isNotFound());
    bob.put(
            "/api/v1/connections/" + connectionId + "/display-name",
            Map.of("displayName", "Nome roubado"))
        .andExpect(status().isNotFound());
    bob.delete("/api/v1/connections/" + connectionId + "/display-name")
        .andExpect(status().isNotFound());
    bob.patch("/api/v1/connections/" + connectionId, Map.of("itemId", "item-remocao-a"))
        .andExpect(status().isNotFound());
    bob.get("/api/v1/connections/" + connectionId + "/quality").andExpect(status().isNotFound());

    assertThat(connectionStatus(firstConnectionId)).isEqualTo("SYNCED");
    assertThat(accountCountByConnection(firstConnectionId)).isEqualTo(1);
  }

  @Test
  void conexaoDesativadaReativaComNovoCodigoValidoSemDuplicarHistorico() throws Exception {
    PLUGGY.addItem("item-remocao-reactivada", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-remocao-reactivada",
        new AccountFixture(
            "acc-remocao", "BANK", "CHECKING_ACCOUNT", "Conta Dup", "1000.00", null));

    alice.delete("/api/v1/connections/" + firstConnectionId).andExpect(status().isNoContent());
    assertThat(connectionStatus(firstConnectionId)).isEqualTo("ITEM_UNAVAILABLE");
    assertThat(accountStatus(firstConnectionId)).isEqualTo("UNAVAILABLE");

    JsonNode reactivated =
        json(
            alice
                .patch(
                    "/api/v1/connections/" + firstConnectionId,
                    Map.of("itemId", "item-remocao-reactivada"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    assertThat(reactivated.path("id").asString()).isEqualTo(firstConnectionId);
    assertThat(connectionStatus(firstConnectionId)).isEqualTo("SYNCED");
    assertThat(accountStatus(firstConnectionId)).isEqualTo("ACTIVE");
    assertThat(accountCountByConnection(firstConnectionId)).isEqualTo(1);
  }

  private String addConnection(String itemId) throws Exception {
    return json(alice
            .post("/api/v1/connections", Map.of("itemId", itemId))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String connectionStatus(String connectionId) {
    var statuses =
        jdbcTemplate.queryForList(
            "select status from pluggy_connection where id = ? and user_id = ?",
            String.class,
            UUID.fromString(connectionId),
            aliceId);
    return statuses.isEmpty() ? null : statuses.getFirst();
  }

  private String accountStatus(String connectionId) {
    return jdbcTemplate.queryForObject(
        "select status from financial_account where connection_id = ? and user_id = ?",
        String.class,
        UUID.fromString(connectionId),
        aliceId);
  }

  private int accountCount() {
    Integer count =
        jdbcTemplate.queryForObject(
            "select count(*) from financial_account where user_id = ?", Integer.class, aliceId);
    return count == null ? 0 : count;
  }

  private int accountCountByConnection(String connectionId) {
    Integer count =
        jdbcTemplate.queryForObject(
            "select count(*) from financial_account where user_id = ? and connection_id = ?",
            Integer.class,
            aliceId,
            UUID.fromString(connectionId));
    return count == null ? 0 : count;
  }

  private String currentBalance() throws Exception {
    return json(alice
            .get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-31")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("currentBalance")
        .asString();
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}

/**
 * Desativação preserva histórico consultável: transações, faturas e relatórios do período continuam
 * acessíveis, embora as contas `UNAVAILABLE` deixem de compor os saldos correntes.
 */
@AutoConfigureMockMvc
class ConnectionDeactivationHistoryIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String USER = "alice.historico";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-historico";

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
    registry.add("delta.sync.scheduler-enabled", () -> false);
  }

  @AfterAll
  static void stopStub() {
    PLUGGY.stop();
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private PluggyRateLimiter rateLimiter;

  private AuthTestClient user;
  private UUID userId;
  private String connectionId;
  private UUID bankAccountId;
  private UUID cardAccountId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret");
    PLUGGY.addItem("item-historico", "Banco Histórico", "UPDATED");
    PLUGGY.setItemNextAutoSyncAt("item-historico", null);
    PLUGGY.addAccount(
        "item-historico",
        new AccountFixture(
            "acc-historico-bank", "BANK", "CHECKING_ACCOUNT", "Conta Histórica", "1500.00", null));
    PLUGGY.addAccount(
        "item-historico",
        new AccountFixture(
            "acc-historico-card",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão Histórico",
            "-100.00",
            Map.of(
                "balanceCloseDate", "2026-10-05",
                "balanceDueDate", "2026-10-15",
                "creditLimit", "5000.00")));
    PLUGGY.addTransaction(
        "acc-historico-bank",
        new TransactionFixture(
            "tx-historico-bank",
            "acc-historico-bank",
            "Mercado Histórico",
            "-50.00",
            "2026-10-20",
            "POSTED",
            "Mercado"));
    PLUGGY.addTransaction(
        "acc-historico-card",
        new TransactionFixture(
            "tx-historico-card",
            "acc-historico-card",
            "Compra Histórica",
            "100.00",
            "2026-10-18",
            "POSTED",
            "Compras"));
    PLUGGY.addBill(
        "acc-historico-card",
        new PluggyStub.BillFixture(
            "bill-historico", "2026-10-05", "2026-10-15", "100.00", "10.00"));

    user = new AuthTestClient(mockMvc, jsonMapper).csrf();
    user.register(USER, PASSWORD).login(USER, PASSWORD);
    userId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_normalized = ?", UUID.class, USER);
    user.put("/api/v1/integrations/pluggy", Map.of("clientId", CLIENT, "clientSecret", "secret"))
        .andExpect(status().isOk());
    connectionId =
        json(user.post("/api/v1/connections", Map.of("itemId", "item-historico"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    bankAccountId = accountId("BANK");
    cardAccountId = accountId("CREDIT");
  }

  @Test
  void desativarMantemTransacoesFaturasERelatoriosConsultaveis() throws Exception {
    JsonNode invoicesBefore =
        json(user.get("/api/v1/cards/" + cardAccountId + "/invoices")).path("items");
    assertThat(invoicesBefore).isNotEmpty();
    String invoiceId = invoicesBefore.get(0).path("id").asString();
    String expensesBefore = dashboardExpenses();

    user.delete("/api/v1/connections/" + connectionId).andExpect(status().isNoContent());

    assertThat(accountStatus(bankAccountId)).isEqualTo("UNAVAILABLE");
    assertThat(accountStatus(cardAccountId)).isEqualTo("UNAVAILABLE");

    JsonNode transactions =
        json(user.get("/api/v1/transactions?accountId=" + bankAccountId)).path("items");
    assertThat(transactions).isNotEmpty();
    assertThat(transactions.toString()).contains("Mercado Histórico");

    JsonNode invoicesAfter =
        json(user.get("/api/v1/cards/" + cardAccountId + "/invoices")).path("items");
    assertThat(invoicesAfter).isNotEmpty();
    assertThat(invoicesAfter.get(0).path("id").asString()).isEqualTo(invoiceId);

    user.get("/api/v1/invoices/" + invoiceId).andExpect(status().isOk());
    assertThat(dashboardExpenses()).isEqualTo(expensesBefore);
    assertThat(dashboardExpenses()).isNotEqualTo("0.00");

    JsonNode summary = json(user.get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-31"));
    assertThat(summary.path("currentBalance").asString()).isEqualTo("0.00");
  }

  private UUID accountId(String type) {
    return jdbcTemplate.queryForObject(
        "select id from financial_account where user_id = ? and connection_id = ? and type = ?",
        UUID.class,
        userId,
        UUID.fromString(connectionId),
        type);
  }

  private String accountStatus(UUID accountId) {
    return jdbcTemplate.queryForObject(
        "select status from financial_account where id = ? and user_id = ?",
        String.class,
        accountId,
        userId);
  }

  private String dashboardExpenses() throws Exception {
    return json(user.get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-31"))
        .path("expenses")
        .asString();
  }

  private JsonNode json(org.springframework.test.web.servlet.ResultActions actions)
      throws Exception {
    return jsonMapper.readTree(actions.andReturn().getResponse().getContentAsString());
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}

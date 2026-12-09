package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.categories.application.CategoryView;
import com.deltafinance.categories.application.LeanCategoriesMigrationService;
import com.deltafinance.categories.application.LeanCategoriesMigrationService.Report;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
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
 * F28: migração da taxonomia enxuta. Monta o estado legado (Aplicações/Resgates, nomes antigos,
 * crédito desviado para "Outros") sobre uma importação real, migra e confere o invariante de 12
 * meses: o resultado não muda; só a redistribuição esperada por R2 entre receitas e despesas.
 */
@AutoConfigureMockMvc
class LeanCategoriesMigrationIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.enxuta";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-enxuta";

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
  @Autowired private com.deltafinance.connections.application.SyncJobService syncJobService;
  @Autowired private LeanCategoriesMigrationService migration;
  @Autowired private CategoryService categoryService;
  @Autowired private CryptoService cryptoService;
  @Autowired private IndexHmacService hmacService;

  private AuthTestClient alice;
  private UUID userId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-enxuta", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-enxuta",
        new AccountFixture("acc-e", "BANK", "CHECKING_ACCOUNT", "Conta E", "1000.00", null));
    tx("tx-aplicacao", "Aplicação RDB", "-500.00", "2026-03-10", "Fixed income");
    tx("tx-resgate", "Resgate RDB", "500.00", "2026-04-10", "Fixed income");
    tx("tx-salario", "Empresa X", "3000.00", "2026-05-05", "Salary");
    tx("tx-mercado", "Mercado", "-200.00", "2026-06-02", "Groceries");
    tx("tx-devolucao", "Devolução mercado", "30.00", "2026-06-20", "Groceries");
    tx("tx-loja-credito", "Crédito loja", "45.00", "2026-07-08", "Shopping");
    tx("tx-pix-in", "Pix recebido terceiro", "80.00", "2026-08-09", "Transfer - PIX");
    tx("tx-pix-out", "Pix enviado terceiro", "-60.00", "2026-08-12", "Transfer - PIX");

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice
        .post("/api/v1/connections", Map.of("itemId", "item-enxuta"))
        .andExpect(status().isCreated());
    userId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_normalized = ?", UUID.class, ALICE);
    categoryService.list(userId);
  }

  private static void tx(String id, String description, String amount, String date, String cat) {
    PLUGGY.addTransaction(
        "acc-e", new TransactionFixture(id, "acc-e", description, amount, date, "POSTED", cat));
  }

  @Test
  void migraFundeRenomeiaERestauraCreditosSemMudarOResultado() throws Exception {
    // Estado importado hoje: Aplicação e Resgate já caem em Investimentos; Pix em sua categoria.
    assertThat(categoryOf("Aplicação RDB")).isEqualTo(id("investimentos"));
    assertThat(categoryOf("Resgate RDB")).isEqualTo(id("investimentos"));
    assertThat(categoryOf("Devolução mercado")).isEqualTo(id("alimentacao"));

    montarEstadoLegado();
    String rule = createRule("Aplicações automáticas", "PHRASE", "aplicacao rdb");
    Map<String, BigDecimal> before = twelveMonths();

    Report dry = migration.migrateUser(userId, true);
    assertThat(dry.dryRun()).isTrue();
    assertThat(dry.transactionsMerged()).isEqualTo(2);
    assertThat(dry.creditsRestored()).isEqualTo(1);
    assertThat(dry.creditsKeptUserChoice()).isEqualTo(1);
    assertThat(categoryOf("Devolução mercado")).isEqualTo(id("outros"));

    Report report = migration.migrateUser(userId, false);
    assertThat(report.transactionsMerged()).isEqualTo(2);
    assertThat(report.rulesRedirected()).isEqualTo(1);
    assertThat(report.categoriesDeactivated()).isEqualTo(2);
    assertThat(report.categoriesRenamed()).isEqualTo(2);
    assertThat(report.renameConflicts()).isZero();
    assertThat(report.kindsChanged()).isEqualTo(2);
    assertThat(report.creditsRestored()).isEqualTo(1);
    assertThat(report.creditsKeptUserChoice()).isEqualTo(1);

    // R7: fusão e nomes. Nada é apagado; as fundidas ficam inativas.
    assertThat(categoryOf("Aplicação RDB")).isEqualTo(id("investimentos"));
    assertThat(categoryOf("Resgate RDB")).isEqualTo(id("investimentos"));
    assertThat(ruleCategory(rule)).isEqualTo(id("investimentos"));
    assertThat(view("Aplicações").active()).isFalse();
    assertThat(view("Resgates").active()).isFalse();
    assertThat(view("Investimentos").kind()).isEqualTo("TRANSFER");
    assertThat(view("Rendimentos").kind()).isEqualTo("INCOME");
    // R8: Pix e transferências é despesa.
    assertThat(view("Pix e transferências").kind()).isEqualTo("EXPENSE");
    // R2: o crédito sem escolha do titular volta à categoria do provedor; o escolhido fica.
    assertThat(categoryOf("Devolução mercado")).isEqualTo(id("alimentacao"));
    assertThat(categorySource("Devolução mercado")).isEqualTo("PROVIDER");
    assertThat(categoryOf("Crédito loja")).isEqualTo(id("outros"));

    Map<String, BigDecimal> after = twelveMonths();
    // Invariante: o resultado em 12 meses é idêntico; só 30,00 migraram de receita para abatimento.
    assertThat(after.get("result")).isEqualByComparingTo(before.get("result"));
    assertThat(before.get("income").subtract(after.get("income"))).isEqualByComparingTo("30.00");
    assertThat(before.get("expenses").subtract(after.get("expenses")))
        .isEqualByComparingTo("30.00");
    // Pix recebido segue como receita (R8); o estorno com escolha do titular em Outros também.
    assertThat(after.get("income")).isEqualByComparingTo("3125.00");

    // Idempotência: marcador de conclusão e, sem ele, nenhuma alteração adicional.
    Report again = migration.migrateUser(userId, false);
    assertThat(again.usersSkipped()).isEqualTo(1);
    jdbcTemplate.update(
        "delete from category_history where user_id = ? and reason = 'DONE'", userId);
    Report forced = migration.migrateUser(userId, false);
    assertThat(forced.transactionsMerged()).isZero();
    assertThat(forced.rulesRedirected()).isZero();
    assertThat(forced.categoriesDeactivated()).isZero();
    assertThat(forced.categoriesRenamed()).isZero();
    assertThat(forced.kindsChanged()).isZero();
    assertThat(forced.creditsRestored()).isZero();
    assertThat(twelveMonths().get("result")).isEqualByComparingTo(before.get("result"));
  }

  @Test
  void reverteAPartirDoHistoricoSemTocarEmEscolhasPosteriores() throws Exception {
    montarEstadoLegado();
    String rule = createRule("Aplicações automáticas", "PHRASE", "aplicacao rdb");
    Map<String, BigDecimal> before = twelveMonths();
    migration.migrateUser(userId, false);

    // Escolha posterior do titular: recategoriza o Resgate; a reversão não pode desfazê-la.
    jdbcTemplate.update(
        "update transaction set category_id = ? where user_id = ? and id = ?",
        id("servicos"),
        userId,
        transactionId("Resgate RDB"));

    Report rollback = migration.rollbackUser(userId);
    assertThat(rollback.transactionsMerged()).isEqualTo(2); // Aplicação + devolução; resgate não
    assertThat(rollback.rulesRedirected()).isEqualTo(1);
    assertThat(categoryOf("Aplicação RDB")).isEqualTo(id("aplicacoes"));
    assertThat(categoryOf("Resgate RDB")).isEqualTo(id("servicos"));
    assertThat(categoryOf("Devolução mercado")).isEqualTo(id("outros"));
    assertThat(categorySource("Devolução mercado")).isEqualTo("DEFAULT_TAXONOMY");
    assertThat(ruleCategory(rule)).isEqualTo(id("aplicacoes"));
    assertThat(view("Aplicações").active()).isTrue();
    assertThat(view("Investimentos").kind()).isEqualTo("OTHER");
    assertThat(view("Rendimentos de investimentos").kind()).isEqualTo("INCOME");
    assertThat(view("Transferências externas").kind()).isEqualTo("OTHER");

    // Depois de desfeita, a migração automática não volta sozinha.
    assertThat(migration.migrateUser(userId, false).usersSkipped()).isEqualTo(1);
    assertThat(before.get("income")).isNotNull();
  }

  @Test
  void nomeJaExistenteNaoQuebraARenomeacao() {
    montarEstadoLegado();
    categoryService.create(userId, "Rendimentos", "INCOME");
    Report report = migration.migrateUser(userId, false);
    assertThat(report.renameConflicts()).isEqualTo(1);
    assertThat(report.categoriesRenamed()).isEqualTo(1);
    assertThat(view("Rendimentos de investimentos")).isNotNull();
  }

  // ------------------------------------------------------------------------------------------

  /** Reproduz o que a base tinha antes: categorias fundidas, nomes antigos, crédito em "Outros". */
  private void montarEstadoLegado() {
    UUID aplicacoes = legacyCategory("aplicacoes", "Aplicações");
    UUID resgates = legacyCategory("resgates", "Resgates");
    move("Aplicação RDB", aplicacoes);
    move("Resgate RDB", resgates);
    jdbcTemplate.update(
        "update category set kind = 'OTHER' where user_id = ? and predefined_key = 'investimentos'",
        userId);
    renameDirect("rendimentos", "Rendimentos de investimentos", "INCOME");
    renameDirect("transferencias_externas", "Transferências externas", "OTHER");
    // Crédito bancário em categoria de despesa que a regra antiga desviou para "Outros".
    move("Devolução mercado", id("outros"));
    jdbcTemplate.update(
        "update transaction set category_source = 'DEFAULT_TAXONOMY' where id = ?",
        transactionId("Devolução mercado"));
    // Outro crédito igual, mas com categoria escolhida pelo titular: precisa ficar.
    move("Crédito loja", id("outros"));
    jdbcTemplate.update(
        "update transaction set category_source = 'USER_OVERRIDE',"
            + " edited_fields = array_append(edited_fields, 'category') where id = ?",
        transactionId("Crédito loja"));
  }

  private UUID legacyCategory(String key, String name) {
    UUID categoryId = UUID.randomUUID();
    jdbcTemplate.update(
        "insert into category (id, user_id, name_enc, normalized_name_hash, kind, predefined_key,"
            + " active, created_at, updated_at) values (?, ?, ?, ?, 'TRANSFER', ?, true, now(),"
            + " now())",
        categoryId,
        userId,
        cryptoService.encrypt(name, new CryptoContext(userId, "category", "name", categoryId)),
        hmacService.hmac("category", name.toLowerCase()),
        key);
    return categoryId;
  }

  private void renameDirect(String key, String name, String kind) {
    UUID categoryId = id(key);
    jdbcTemplate.update(
        "update category set name_enc = ?, normalized_name_hash = ?, kind = ? where id = ?",
        cryptoService.encrypt(name, new CryptoContext(userId, "category", "name", categoryId)),
        hmacService.hmac("category", name.toLowerCase()),
        kind,
        categoryId);
  }

  private void move(String description, UUID category) {
    jdbcTemplate.update(
        "update transaction set category_id = ? where id = ?",
        category,
        transactionId(description));
  }

  private UUID id(String key) {
    return jdbcTemplate.queryForObject(
        "select id from category where user_id = ? and predefined_key = ?",
        UUID.class,
        userId,
        key);
  }

  private CategoryView view(String name) {
    return categoryService.listExisting(userId).stream()
        .filter(category -> category.name().equals(name))
        .findFirst()
        .orElse(null);
  }

  private UUID transactionId(String description) {
    return UUID.fromString(transaction(description).path("id").asString());
  }

  private UUID categoryOf(String description) {
    return UUID.fromString(transaction(description).path("categoryId").asString());
  }

  private String categorySource(String description) {
    return jdbcTemplate.queryForObject(
        "select category_source from transaction where id = ?",
        String.class,
        transactionId(description));
  }

  private UUID ruleCategory(String ruleId) {
    return jdbcTemplate.queryForObject(
        "select category_id from categorization_rule where id = ?",
        UUID.class,
        UUID.fromString(ruleId));
  }

  private JsonNode transaction(String description) {
    try {
      JsonNode page =
          jsonMapper.readTree(
              alice
                  .get("/api/v1/transactions?from=2026-01-01&to=2026-12-31&pageSize=100")
                  .andExpect(status().isOk())
                  .andReturn()
                  .getResponse()
                  .getContentAsString());
      for (JsonNode item : page.path("items")) {
        if (description.equals(item.path("description").asString())) {
          return item;
        }
      }
    } catch (Exception exception) {
      throw new AssertionError(exception);
    }
    throw new AssertionError("Transação não encontrada: " + description);
  }

  private String createRule(String name, String kind, String value) throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("name", name);
    body.put("matcherKind", kind);
    body.put("matcherValue", value);
    body.put("categoryId", id("aplicacoes").toString());
    body.put("priority", 500);
    return jsonMapper
        .readTree(
            alice
                .post("/api/v1/categorization-rules", body)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
        .path("id")
        .asString();
  }

  /** Soma os 12 meses de 2026 (resumo mensal do Início). */
  private Map<String, BigDecimal> twelveMonths() throws Exception {
    BigDecimal income = BigDecimal.ZERO;
    BigDecimal expenses = BigDecimal.ZERO;
    for (int month = 1; month <= 12; month++) {
      String from = String.format("2026-%02d-01", month);
      String to =
          java.time.LocalDate.parse(from)
              .withDayOfMonth(java.time.LocalDate.parse(from).lengthOfMonth())
              .toString();
      JsonNode summary =
          jsonMapper.readTree(
              alice
                  .get("/api/v1/dashboard/summary?from=" + from + "&to=" + to)
                  .andExpect(status().isOk())
                  .andReturn()
                  .getResponse()
                  .getContentAsString());
      income = income.add(new BigDecimal(summary.path("income").asString()));
      expenses = expenses.add(new BigDecimal(summary.path("expenses").asString()));
    }
    return Map.of("income", income, "expenses", expenses, "result", income.subtract(expenses));
  }
}

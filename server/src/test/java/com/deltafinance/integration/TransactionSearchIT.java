package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PostgresTestBase;
import com.deltafinance.transactions.application.SearchIndexBackfillService;
import com.deltafinance.transactions.application.SearchIndexStateService;
import com.deltafinance.transactions.config.SearchProperties;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Busca global (F04): fora da página, acentos, AND, prefixo, filtros, cursor, cobertura e A/B. */
@AutoConfigureMockMvc
class TransactionSearchIT extends PostgresTestBase {

  private static final String ALICE = "alice.busca";
  private static final String BOB = "bob.busca";
  private static final String PASSWORD = "cavalo correto bateria grampo";

  @Autowired private MockMvc mockMvc;
  @Autowired private JsonMapper jsonMapper;
  @Autowired private SearchIndexBackfillService backfillService;
  @Autowired private SearchIndexStateService stateService;
  @Autowired private SearchProperties searchProperties;

  @Autowired
  private com.deltafinance.transactions.application.TransactionSearchQueryService searchService;

  private AuthTestClient alice;
  private AuthTestClient bob;
  private String aliceAccount;
  private String bobAccount;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    aliceAccount = createAccount(alice, "Conta Alfa");
    bobAccount = createAccount(bob, "Conta Beta");
    completaBackfill();
  }

  @Test
  void encontraTransacaoAntigaForaDaPrimeiraPaginaComContagemECobertura() throws Exception {
    for (int index = 0; index < 30; index++) {
      create(alice, aliceAccount, "DEBIT", "10.00", "Registro " + index, "2026-09-01", null);
    }
    create(alice, aliceAccount, "DEBIT", "42.90", "Padaria Histórica", "2025-01-05", null);
    completaBackfill();

    JsonNode body =
        get(alice, "/api/v1/transactions?q=padaria&limit=5&from=2025-01-01&to=2025-01-31");
    assertThat(body.path("items")).hasSize(1);
    assertThat(body.path("items").get(0).path("description").asString())
        .isEqualTo("Padaria Histórica");
    assertThat(body.path("total").asLong()).isEqualTo(1);
    assertThat(body.path("coverage").path("status").asString()).isEqualTo("FULL");
    assertThat(body.path("coverage").path("indexedCount").asLong())
        .isEqualTo(body.path("coverage").path("totalCount").asLong());
  }

  @Test
  void ignoraAcentosCaixaEPontuacao() throws Exception {
    create(alice, aliceAccount, "DEBIT", "20.00", "Alimentação — Padaria", "2026-10-15", null);
    create(alice, aliceAccount, "DEBIT", "10.00", "Outro lugar", "2026-10-16", null);
    completaBackfill();

    assertThat(get(alice, "/api/v1/transactions?q=alimentacao").path("items")).hasSize(1);
    assertThat(get(alice, "/api/v1/transactions?q=ALIMENTAÇÃO").path("items")).hasSize(1);
    assertThat(get(alice, "/api/v1/transactions?q=padaria").path("items")).hasSize(1);
  }

  @Test
  void combinaMultiplosTermosComAndEPrefixo() throws Exception {
    create(alice, aliceAccount, "DEBIT", "30.00", "Mercado Livre Centro", "2026-10-10", null);
    create(alice, aliceAccount, "DEBIT", "30.00", "Mercado Pago", "2026-10-11", null);
    create(alice, aliceAccount, "DEBIT", "30.00", "Livraria Central", "2026-10-12", null);
    completaBackfill();

    assertThat(get(alice, "/api/v1/transactions?q=mercado livre").path("items")).hasSize(1);
    assertThat(get(alice, "/api/v1/transactions?q=merc").path("items")).hasSize(2);
    assertThat(get(alice, "/api/v1/transactions?q=merc&prefix=false").path("items")).isEmpty();
    assertThat(get(alice, "/api/v1/transactions?q=casa").path("items")).isEmpty();
  }

  @Test
  void aplicaFiltrosEstruturadosSemBuscarNomeDeContaOuCategoria() throws Exception {
    String category =
        json(alice
                .post("/api/v1/categories", Map.of("name", "Pets", "kind", "EXPENSE"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    create(alice, aliceAccount, "DEBIT", "25.00", "Ração Premium", "2026-10-01", category);
    create(alice, aliceAccount, "DEBIT", "35.00", "Brinquedo", "2026-10-02", null);
    completaBackfill();

    JsonNode byCategory = get(alice, "/api/v1/transactions?q=racao&categoryId=" + category);
    assertThat(byCategory.path("items")).hasSize(1);

    JsonNode uncategorized = get(alice, "/api/v1/transactions?q=brinquedo&uncategorized=true");
    assertThat(uncategorized.path("items")).hasSize(1);
    assertThat(uncategorized.path("items").get(0).path("categoryId").isNull()).isTrue();

    assertThat(get(alice, "/api/v1/transactions?q=pets").path("items")).isEmpty();
    assertCode(
        "/api/v1/transactions?q=racao&uncategorized=true&categoryId=" + category,
        "SEARCH_INVALID_FILTER");
  }

  @Test
  void paginaPorCursorSemDuplicarNemOmitir() throws Exception {
    for (int index = 0; index < 5; index++) {
      create(
          alice, aliceAccount, "DEBIT", "10.00", "Comum " + index, "2026-10-0" + (index + 1), null);
    }
    completaBackfill();

    List<String> ids = new ArrayList<>();
    String cursor = null;
    do {
      String url =
          "/api/v1/transactions?q=comum&limit=2&prefix=false"
              + (cursor == null ? "" : "&cursor=" + cursor);
      JsonNode page = get(alice, url);
      page.path("items").forEach(item -> ids.add(item.path("id").asString()));
      cursor = page.path("nextCursor").isNull() ? null : page.path("nextCursor").asString();
    } while (cursor != null);

    assertThat(ids).hasSize(5).doesNotHaveDuplicates();
  }

  @Test
  void limiteDeFrequenciaRetorna429ComRetryAfter() throws Exception {
    AuthTestClient limited = new AuthTestClient(mockMvc, jsonMapper).csrf();
    limited.register("alice.rate.limit", PASSWORD).login("alice.rate.limit", PASSWORD);
    int original = searchProperties.getRateLimit();
    searchProperties.setRateLimit(1);
    try {
      limited.get("/api/v1/transactions?q=limite");
      limited
          .get("/api/v1/transactions?q=limite")
          .andExpect(status().isTooManyRequests())
          .andExpect(jsonPath("$.code").value("SEARCH_RATE_LIMITED"))
          .andExpect(header().exists("Retry-After"));
    } finally {
      searchProperties.setRateLimit(original);
    }
  }

  @Test
  void buscaUsaFaixaDeValorECurrencySemConverterMoeda() throws Exception {
    create(alice, aliceAccount, "DEBIT", "55.00", "Compra limite", "2026-10-01", null);
    create(alice, aliceAccount, "DEBIT", "15.00", "Compra barata", "2026-10-02", null);
    create(alice, aliceAccount, "CREDIT", "55.00", "Entrada limite", "2026-10-03", null);
    completaBackfill();

    JsonNode body = get(alice, "/api/v1/transactions?q=limite&minAmount=50&maxAmount=60");
    assertThat(body.path("items")).hasSize(2);
    assertThat(body.path("total").asLong()).isEqualTo(2);

    assertThat(get(alice, "/api/v1/transactions?q=limite&currency=USD").path("items")).isEmpty();
    assertThat(get(alice, "/api/v1/transactions?q=limite&currency=BRL").path("items")).hasSize(2);
  }

  @Test
  void semQPreservaListaAtualComTotalVisivelECoverageNulo() throws Exception {
    create(alice, aliceAccount, "DEBIT", "10.00", "Sem busca", "2026-10-01", null);
    completaBackfill();

    JsonNode body = get(alice, "/api/v1/transactions");
    assertThat(body.path("items")).hasSize(1);
    assertThat(body.path("total").asLong()).isEqualTo(1L);
    assertThat(body.path("coverage").isNull()).isTrue();
  }

  @Test
  void semCategoriaEMoedaFiltramSemTermoDeBusca() throws Exception {
    String categoryId = createCategory(alice, "Categoria busca");
    String usdAccount = createAccount(alice, "Conta Dólar", "USD");
    create(alice, aliceAccount, "DEBIT", "10.00", "Com categoria", "2026-10-01", categoryId);
    create(alice, usdAccount, "DEBIT", "20.00", "Sem categoria dólar", "2026-10-02", null);

    JsonNode uncategorized = get(alice, "/api/v1/transactions?uncategorized=true");
    assertThat(uncategorized.path("items")).hasSize(1);
    assertThat(uncategorized.path("items").get(0).path("description").asString())
        .isEqualTo("Sem categoria dólar");
    assertThat(uncategorized.path("total").asLong()).isEqualTo(1L);

    JsonNode usd = get(alice, "/api/v1/transactions?currency=USD");
    assertThat(usd.path("items")).hasSize(1);
    assertThat(usd.path("items").get(0).path("currency").asString()).isEqualTo("USD");
    assertThat(usd.path("total").asLong()).isEqualTo(1L);
  }

  @Test
  void isolaResultadosEntreUsuarios() throws Exception {
    create(alice, aliceAccount, "DEBIT", "10.00", "Segredo Alice", "2026-10-01", null);
    create(bob, bobAccount, "DEBIT", "10.00", "Segredo Bob", "2026-10-01", null);
    completaBackfill();

    assertThat(get(alice, "/api/v1/transactions?q=segredo").path("items")).hasSize(1);
    assertThat(
            get(alice, "/api/v1/transactions?q=segredo")
                .path("items")
                .get(0)
                .path("description")
                .asString())
        .isEqualTo("Segredo Alice");
    assertThat(get(bob, "/api/v1/transactions?q=segredo").path("items")).hasSize(1);
    assertThat(
            get(bob, "/api/v1/transactions?q=segredo")
                .path("items")
                .get(0)
                .path("description")
                .asString())
        .isEqualTo("Segredo Bob");
    // Tentar escolher o titular pela query é ignorado: o escopo continua sendo o da sessão.
    assertThat(get(alice, "/api/v1/transactions?q=segredo&user_id=" + UUID_OTHER).path("items"))
        .hasSize(1);
  }

  @Test
  void rejeitaTermosInvalidosComCodigosEstaveis() throws Exception {
    assertCode("/api/v1/transactions?q=a", "SEARCH_TERM_TOO_SHORT");
    assertCode("/api/v1/transactions?q=" + "a".repeat(65), "SEARCH_TERM_TOO_LONG");
    assertCode("/api/v1/transactions?q=aa+bb+cc+dd+ee+ff", "SEARCH_TOO_MANY_TERMS");
    assertCode("/api/v1/transactions?q=mercado&currency=REAL", "SEARCH_INVALID_FILTER");
    assertCode("/api/v1/transactions?q=mercado&currency=AAA", "SEARCH_INVALID_FILTER");
    assertCode("/api/v1/transactions?q=mercado&minAmount=60&maxAmount=50", "SEARCH_INVALID_FILTER");
  }

  @Test
  void normalizacaoDeApostrofoNaoRejeitaTermoValido() throws Exception {
    create(alice, aliceAccount, "DEBIT", "10.00", "D'Ávila Padaria", "2026-10-01", null);
    completaBackfill();

    assertThat(get(alice, "/api/v1/transactions?q=d'avila").path("items")).hasSize(1);
    assertThat(get(alice, "/api/v1/transactions?q=e-commerce").path("items")).isEmpty();
  }

  @Test
  void contagemPorFaixaDeValorSemQPermiteSelecionarTodos() throws Exception {
    create(alice, aliceAccount, "DEBIT", "10.00", "Barata", "2026-10-01", null);
    create(alice, aliceAccount, "DEBIT", "20.00", "Cara", "2026-10-02", null);

    JsonNode body = get(alice, "/api/v1/transactions?minAmount=15&maxAmount=25");
    assertThat(body.path("items")).hasSize(1);
    assertThat(body.path("total").asLong()).isEqualTo(1L);
  }

  @Test
  void criacaoCorrecaoEExclusaoAtualizamIndice() throws Exception {
    JsonNode created =
        create(alice, aliceAccount, "DEBIT", "10.00", "Descrição original", "2026-10-01", null);
    String id = created.path("id").asString();
    assertThat(get(alice, "/api/v1/transactions?q=original").path("items")).hasSize(1);

    alice
        .patch("/api/v1/transactions/" + id, Map.of("description", "Descrição corrigida"))
        .andExpect(status().isOk());
    // A descrição efetiva corrigida entra na busca; a original do provedor continua pesquisável
    // como auditoria (field_source=SOURCE).
    assertThat(get(alice, "/api/v1/transactions?q=original").path("items")).hasSize(1);
    assertThat(get(alice, "/api/v1/transactions?q=corrigida").path("items")).hasSize(1);

    alice.delete("/api/v1/transactions/" + id).andExpect(status().isNoContent());
    assertThat(get(alice, "/api/v1/transactions?q=corrigida").path("items")).isEmpty();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_search_token where user_id ="
                    + " (select id from app_user where username_normalized = ?)",
                Long.class,
                ALICE))
        .isZero();
  }

  @Test
  void indiceNaoArmazenaTextoPlanoNemTokensCurtos() throws Exception {
    create(alice, aliceAccount, "DEBIT", "10.00", "Padaria Central", "2026-10-01", null);
    completaBackfill();

    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from information_schema.columns"
                    + " where table_name = 'transaction_search_token'"
                    + " and column_name in ('term','description','text','value','token_length')",
                Integer.class))
        .isZero();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_search_token where octet_length(token_hmac) <> 32",
                Integer.class))
        .isZero();
    assertThat(
            jdbcTemplate.queryForObject(
                "select count(*) from transaction_search_token where token_kind not in"
                    + " ('EXACT','PREFIX')",
                Integer.class))
        .isZero();
  }

  @Test
  void indiceIndisponivelRetornaErroEstavelESemResultadoVazio() throws Exception {
    create(alice, aliceAccount, "DEBIT", "10.00", "Padaria Indisponivel", "2026-10-01", null);
    completaBackfill();
    UUID userId = userId();
    jdbcTemplate.update("delete from transaction_search_token where user_id = ?", userId);
    stateService.recordFailure(userId, "SEARCH_INDEX_FAILED");

    String term = "padaria";
    String body =
        alice
            .get("/api/v1/transactions?q=" + term)
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath("$.code").value("SEARCH_INDEX_UNAVAILABLE"))
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertThat(body).doesNotContain(term).doesNotContain("Padaria Indisponivel");

    // Reindexar restaura a busca e a cobertura completa, sem depender de reiniciar o processo.
    completaBackfill();
    JsonNode recovered = get(alice, "/api/v1/transactions?q=" + term);
    assertThat(recovered.path("items")).hasSize(1);
    assertThat(recovered.path("coverage").path("status").asString()).isEqualTo("FULL");
  }

  @Test
  void buscaDesabilitadaNaoIgnoraQNemDevolveListaSemBusca() throws Exception {
    searchProperties.setQueryEnabled(false);
    try {
      alice
          .get("/api/v1/transactions?q=algo")
          .andExpect(status().isServiceUnavailable())
          .andExpect(jsonPath("$.code").value("SEARCH_INDEX_UNAVAILABLE"));
    } finally {
      searchProperties.setQueryEnabled(true);
    }
  }

  @Test
  void faixaDeValorAmplaDemaisRetornaErroEstavelSemEcoarTermo() throws Exception {
    create(alice, aliceAccount, "DEBIT", "10.00", "Compra limite", "2026-10-01", null);
    create(alice, aliceAccount, "DEBIT", "20.00", "Compra limite dois", "2026-10-02", null);
    completaBackfill();

    int original = searchProperties.getMaxAmountScan();
    searchProperties.setMaxAmountScan(1);
    try {
      String body =
          alice
              .get("/api/v1/transactions?q=limite&minAmount=1")
              .andExpect(status().isUnprocessableEntity())
              .andExpect(jsonPath("$.code").value("SEARCH_TOO_BROAD"))
              .andReturn()
              .getResponse()
              .getContentAsString();
      assertThat(body).doesNotContain("limite");
    } finally {
      searchProperties.setMaxAmountScan(original);
    }
    assertThat(get(alice, "/api/v1/transactions?q=limite&minAmount=1").path("items")).hasSize(2);
  }

  @Test
  void erroDeBuscaNaoEcoaTermoNemPersisteTexto() throws Exception {
    String term = "termo-super-secreto";
    String body =
        alice
            .get(
                "/api/v1/transactions?q="
                    + term
                    + "&uncategorized=true&categoryId=00000000-0000-0000-0000-000000000001")
            .andExpect(status().isUnprocessableEntity())
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertThat(body).doesNotContain(term).doesNotContain("categoryId");
    assertThat(
            jdbcTemplate.queryForObject(
                "select coalesce(string_agg(token_hmac::text, ','), '') from transaction_search_token",
                String.class))
        .doesNotContain(term);
  }

  @Test
  void idsDaBuscaIgnoramPeriodoRespeitamTitularETeto() throws Exception {
    create(alice, aliceAccount, "DEBIT", "10.00", "Cafe um", "2025-01-05", null);
    create(alice, aliceAccount, "DEBIT", "10.00", "Cafe dois", "2026-10-10", null);
    create(alice, aliceAccount, "DEBIT", "10.00", "Cafe tres", "2026-10-11", null);
    create(bob, bobAccount, "DEBIT", "10.00", "Cafe alheio", "2026-10-10", null);
    completaBackfill();
    var criteria =
        new com.deltafinance.transactions.application.SearchCriteria(
            List.of("cafe"),
            true,
            null,
            null,
            false,
            null,
            null,
            null,
            java.time.LocalDate.of(2026, 10, 1),
            java.time.LocalDate.of(2026, 10, 31),
            null,
            null,
            null);

    var all = searchService.matchingIds(userId(), criteria, 3);
    assertThat(all.ids()).hasSize(3);
    assertThat(all.overCap()).isFalse();
    assertThat(all.coverage().status()).isEqualTo("FULL");

    var capped = searchService.matchingIds(userId(), criteria, 2);
    assertThat(capped.overCap()).isTrue();
    assertThat(capped.ids()).hasSize(3);
  }

  @Test
  void filtroPorMarcaCombinaComBuscaEPaginacao() throws Exception {
    String ignored =
        create(alice, aliceAccount, "DEBIT", "-10.00", "Mercado marca", "2026-11-01", null)
            .path("id")
            .asString();
    String included =
        create(alice, aliceAccount, "DEBIT", "-20.00", "Mercado outro", "2026-11-02", null)
            .path("id")
            .asString();
    create(alice, aliceAccount, "DEBIT", "-30.00", "Padaria", "2026-11-03", null);
    alice
        .patch("/api/v1/transactions/" + ignored, Map.of("excludedFromAnalysis", true))
        .andExpect(status().isOk());

    JsonNode onlyIgnored =
        get(alice, "/api/v1/transactions?q=mercado&excludedFromAnalysis=true&limit=1");
    assertThat(onlyIgnored.path("total").asInt()).isEqualTo(1);
    assertThat(onlyIgnored.path("items")).hasSize(1);
    assertThat(onlyIgnored.path("items").get(0).path("id").asString()).isEqualTo(ignored);

    JsonNode onlyIncluded =
        get(alice, "/api/v1/transactions?q=mercado&excludedFromAnalysis=false&limit=1");
    assertThat(onlyIncluded.path("total").asInt()).isEqualTo(1);
    assertThat(onlyIncluded.path("items").get(0).path("id").asString()).isEqualTo(included);

    JsonNode both = get(alice, "/api/v1/transactions?q=mercado&limit=1");
    assertThat(both.path("total").asInt()).isEqualTo(2);
    assertThat(both.path("hasMore").asBoolean()).isTrue();
  }

  private void completaBackfill() {
    for (int attempt = 0; attempt < 20; attempt++) {
      if (backfillService.runTick() == 0) {
        return;
      }
    }
    throw new IllegalStateException("backfill não convergiu");
  }

  private UUID userId() {
    return jdbcTemplate.queryForObject(
        "select id from app_user where username_normalized = ?", UUID.class, ALICE);
  }

  private static final String UUID_OTHER = "00000000-0000-0000-0000-000000000001";

  private JsonNode create(
      AuthTestClient client,
      String accountId,
      String type,
      String amount,
      String description,
      String postedOn,
      String categoryId)
      throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("accountId", accountId);
    body.put("type", type);
    body.put("amount", amount);
    body.put("description", description);
    body.put("postedOn", postedOn);
    if (categoryId != null) {
      body.put("categoryId", categoryId);
    }
    String content =
        client
            .post("/api/v1/transactions", body)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return json(content);
  }

  private String createAccount(AuthTestClient client, String alias) throws Exception {
    return createAccount(client, alias, "BRL");
  }

  private String createAccount(AuthTestClient client, String alias, String currency)
      throws Exception {
    String content =
        client
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", "CASH",
                    "alias", alias,
                    "referenceBalance", "1000.00",
                    "referenceDate", "2026-10-01T12:00:00Z",
                    "currency", currency))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return json(content).path("id").asString();
  }

  private String createCategory(AuthTestClient client, String name) throws Exception {
    String content =
        client
            .post("/api/v1/categories", Map.of("name", name, "kind", "EXPENSE"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return json(content).path("id").asString();
  }

  private JsonNode get(AuthTestClient client, String url) throws Exception {
    return json(
        client.get(url).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  private void assertCode(String url, String code) throws Exception {
    alice
        .get(url)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value(code));
  }

  private JsonNode json(String content) {
    return jsonMapper.readTree(content);
  }
}

package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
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
 * Consulta somente leitura da fatura por mês de vencimento (F12).
 *
 * <p>Cobre local, isolamento entre titulares, conta não CREDIT, mês vazio com vizinha tipada,
 * invoiceId incompatível, mês inválido e leitura repetida sem gravação.
 */
@AutoConfigureMockMvc
@org.springframework.context.annotation.Import(InvoiceMonthIT.FixedClock.class)
class InvoiceMonthIT extends PostgresTestBase {

  @org.springframework.boot.test.context.TestConfiguration
  static class FixedClock {
    @org.springframework.context.annotation.Bean
    @org.springframework.context.annotation.Primary
    com.deltafinance.shared.time.Clock fixedClock() {
      return com.deltafinance.shared.time.Clock.fixed(
          java.time.Instant.parse("2026-12-06T12:00:00Z"),
          java.time.ZoneId.of("America/Sao_Paulo"));
    }
  }

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.mes.fatura";
  private static final String BOB = "bob.mes.fatura";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String CLIENT = "client-alice-mes-fatura";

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

  private AuthTestClient alice;
  private AuthTestClient bob;
  private String cardId;
  private String bankId;
  private String emptyCardId;
  private String billOnlyCardId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(CLIENT, "secret-alice");
    PLUGGY.addItem("item-mes", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-mes",
        new AccountFixture("acc-bank", "BANK", "CHECKING_ACCOUNT", "Conta Alfa", "1000.00", null));
    PLUGGY.addAccount(
        "item-mes",
        new AccountFixture(
            "acc-card",
            "CREDIT",
            "CREDIT_CARD",
            "Cartão Alfa",
            "0.00",
            Map.of(
                "balanceCloseDate", "2026-12-05",
                "balanceDueDate", "2026-12-15",
                "creditLimit", "5000.00")));
    PLUGGY.addAccount(
        "item-mes",
        new AccountFixture(
            "acc-card-empty", "CREDIT", "CREDIT_CARD", "Cartão sem histórico", "0.00", null));
    PLUGGY.addAccount(
        "item-mes",
        new AccountFixture(
            "acc-card-bill", "CREDIT", "CREDIT_CARD", "Cartão só Bill", "0.00", null));
    PLUGGY.addBill(
        "acc-card-bill",
        new com.deltafinance.support.PluggyStub.BillFixture(
            "bill-nov", "2026-10-12T00:00:00.000Z", "2026-11-19T00:00:00.000Z", "80.00", "8.00"));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    alice.post("/api/v1/connections", Map.of("itemId", "item-mes")).andExpect(status().isCreated());

    for (JsonNode account :
        json(alice
                .get("/api/v1/accounts")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")) {
      if ("Cartão Alfa".equals(account.path("alias").asString())) {
        cardId = account.path("id").asString();
      }
      if ("Conta Alfa".equals(account.path("alias").asString())) {
        bankId = account.path("id").asString();
      }
      if ("Cartão sem histórico".equals(account.path("alias").asString())) {
        emptyCardId = account.path("id").asString();
      }
      if ("Cartão só Bill".equals(account.path("alias").asString())) {
        billOnlyCardId = account.path("id").asString();
      }
    }
    assertThat(cardId).isNotBlank();
    assertThat(bankId).isNotBlank();
    assertThat(emptyCardId).isNotBlank();
    assertThat(billOnlyCardId).isNotBlank();

    purchase("2026-11-03", "60.00", "Compra de novembro");
    purchase("2026-12-01", "40.00", "Compra de dezembro");

    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
  }

  @Test
  void abreAFaturaPeloMesDeVencimentoComTotalDeComprasAutoritativo() throws Exception {
    JsonNode november = month("2026-11");

    assertThat(november.path("dueDate").asString()).isEqualTo("2026-11-15");
    assertThat(november.path("cardAccountId").asString()).isEqualTo(cardId);
    assertThat(november.path("purchasesTotal").asString()).isEqualTo("60.00");
    assertThat(november.path("items")).hasSize(1);
    assertThat(november.path("items").get(0).path("occurredOn").asString()).isEqualTo("2026-11-03");
    assertThat(november.path("sameMonthInvoices")).hasSize(1);
    assertThat(november.path("sameMonthInvoices").get(0).path("id").asString())
        .isEqualTo(november.path("id").asString());

    JsonNode december = month("2026-12");
    assertThat(december.path("dueDate").asString()).isEqualTo("2026-12-15");
    assertThat(december.path("purchasesTotal").asString()).isEqualTo("40.00");
  }

  @Test
  void selecionaFaturaEspecificaDoRecorteEPreservaOMesmoDetalhe() throws Exception {
    JsonNode november = month("2026-11");
    JsonNode selected =
        json(
            alice
                .get(
                    "/api/v1/cards/"
                        + cardId
                        + "/invoices/by-month/2026-11?invoiceId="
                        + november.path("id").asString())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(selected.path("id").asString()).isEqualTo(november.path("id").asString());
    assertThat(selected.path("items")).hasSize(1);
  }

  @Test
  void mesVazioDevolveVizinhaTipadaSemCriarFatura() throws Exception {
    String before = invoiceCount();

    alice
        .get("/api/v1/cards/" + cardId + "/invoices/by-month/2025-01")
        .andExpect(status().isNotFound())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code")
                .value("INVOICE_MONTH_NOT_FOUND"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                    "$.nearestInvoice.dueDate")
                .value("2026-11-15"));

    alice
        .get("/api/v1/cards/" + cardId + "/invoices/by-month/2025-01")
        .andExpect(status().isNotFound());
    assertThat(invoiceCount()).isEqualTo(before);
  }

  @Test
  void cartaoSemHistoricoDevolveMesVazioSemSugestao() throws Exception {
    alice
        .get("/api/v1/cards/" + emptyCardId + "/invoices/by-month/2026-11")
        .andExpect(status().isNotFound())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code")
                .value("INVOICE_MONTH_NOT_FOUND"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                    "$.nearestInvoice")
                .doesNotExist());
  }

  @Test
  void faturaExclusivamenteOficialTemTotalMasNaoTemTotalDeCompras() throws Exception {
    JsonNode official =
        json(
            alice
                .get("/api/v1/cards/" + billOnlyCardId + "/invoices/by-month/2026-11")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());

    assertThat(official.path("officialOnly").asBoolean()).isTrue();
    assertThat(official.path("dueDate").asString()).isEqualTo("2026-11-19");
    assertThat(official.path("total").asString()).isEqualTo("80.00");
    assertThat(official.path("purchasesTotal").isNull()).isTrue();
    assertThat(official.path("items")).isEmpty();
    assertThat(official.path("sameMonthInvoices")).hasSize(1);
  }

  @Test
  void invoiceIdIncompativelDevolveNotFoundSemSugestao() throws Exception {
    JsonNode december = month("2026-12");
    alice
        .get(
            "/api/v1/cards/"
                + cardId
                + "/invoices/by-month/2026-11?invoiceId="
                + december.path("id").asString())
        .andExpect(status().isNotFound())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code")
                .value("NOT_FOUND"))
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                    "$.nearestInvoice")
                .doesNotExist());
  }

  @Test
  void cartaoAlheioRespondeComoInexistente() throws Exception {
    bob.get("/api/v1/cards/" + cardId + "/invoices/by-month/2026-11")
        .andExpect(status().isNotFound())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code")
                .value("NOT_FOUND"));
  }

  @Test
  void contaQueNaoECartaoDeCreditoFalhaComValidacao() throws Exception {
    alice
        .get("/api/v1/cards/" + bankId + "/invoices/by-month/2026-11")
        .andExpect(status().isUnprocessableEntity())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code")
                .value("VALIDATION_FAILED"));
  }

  @Test
  void mesMalformadoFalhaComInvalidRequest() throws Exception {
    alice
        .get("/api/v1/cards/" + cardId + "/invoices/by-month/2026-13")
        .andExpect(status().isBadRequest())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code")
                .value("INVALID_REQUEST"));
  }

  @Test
  void leituraRepetidaNaoGravaNemAlteraFaturas() throws Exception {
    String before = invoiceCount();
    month("2026-11");
    month("2026-12");
    month("2026-11");
    assertThat(invoiceCount()).isEqualTo(before);
  }

  private void purchase(String postedOn, String amount, String description) throws Exception {
    Map<String, Object> purchase = new LinkedHashMap<>();
    purchase.put("accountId", cardId);
    purchase.put("type", "DEBIT");
    purchase.put("postedOn", postedOn);
    purchase.put("amount", amount);
    purchase.put("description", description);
    alice.post("/api/v1/transactions", purchase).andExpect(status().isCreated());
  }

  private JsonNode month(String month) throws Exception {
    return json(
        alice
            .get("/api/v1/cards/" + cardId + "/invoices/by-month/" + month)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String invoiceCount() {
    return jdbcTemplate.queryForObject("select count(*) from invoice", String.class);
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}

package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.integrations.infrastructure.PluggyRateLimiter;
import com.deltafinance.support.AuthTestClient;
import com.deltafinance.support.PluggyStub;
import com.deltafinance.support.PluggyStub.AccountFixture;
import com.deltafinance.support.PluggyStub.TransactionFixture;
import com.deltafinance.support.PostgresTestBase;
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

/** Sugestões determinísticas, confirmação/rejeição e falsos positivos (T106). */
@AutoConfigureMockMvc
class InternalMatchIT extends PostgresTestBase {

  private static final PluggyStub PLUGGY = new PluggyStub();
  private static final String ALICE = "alice.match";
  private static final String BOB = "bob.match";
  private static final String PASSWORD = "cavalo correto bateria grampo";
  private static final String ALICE_CLIENT = "client-alice-match";
  private static final String BOB_CLIENT = "client-bob-match";

  @DynamicPropertySource
  static void pluggyProperties(DynamicPropertyRegistry registry) {
    registry.add("delta.pluggy.base-url", PLUGGY::baseUrl);
    // A remoção na origem usa a janela diária; mantenha as datas fixas do teste cobertas.
    registry.add("delta.sync.daily-window-days", () -> "3650");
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
  private AuthTestClient bob;
  private String bankAccountId;
  private String creditAccountId;

  @BeforeEach
  void setUp() throws Exception {
    cleanIdentityData();
    PLUGGY.reset();
    rateLimiter.reset();
    PLUGGY.registerClient(ALICE_CLIENT, "secret-alice");
    PLUGGY.registerClient(BOB_CLIENT, "secret-bob");
    PLUGGY.addItem("item-alice", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture("acc-alice", "BANK", "CHECKING_ACCOUNT", "Conta Alfa", "1000.00", null));
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture("card-alice", "CREDIT", "CREDIT_CARD", "Cartão Alfa", "0.00", null));
    PLUGGY.addItem("item-bob", "Banco Beta", "UPDATED");
    PLUGGY.addAccount(
        "item-bob",
        new AccountFixture("acc-bob", "BANK", "CHECKING_ACCOUNT", "Conta Beta", "500.00", null));

    alice = new AuthTestClient(mockMvc, jsonMapper).csrf();
    bob = new AuthTestClient(mockMvc, jsonMapper).csrf();
    alice.register(ALICE, PASSWORD).login(ALICE, PASSWORD);
    bob.register(BOB, PASSWORD).login(BOB, PASSWORD);
    alice
        .put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", ALICE_CLIENT, "clientSecret", "secret-alice"))
        .andExpect(status().isOk());
    bob.put(
            "/api/v1/integrations/pluggy",
            Map.of("clientId", BOB_CLIENT, "clientSecret", "secret-bob"))
        .andExpect(status().isOk());
    alice
        .post("/api/v1/connections", Map.of("itemId", "item-alice"))
        .andExpect(status().isCreated());
    bob.post("/api/v1/connections", Map.of("itemId", "item-bob")).andExpect(status().isCreated());

    for (JsonNode account : accounts(alice).path("items")) {
      if ("BANK".equals(account.path("type").asString())) {
        bankAccountId = account.path("id").asString();
      }
      if ("CREDIT".equals(account.path("type").asString())) {
        creditAccountId = account.path("id").asString();
      }
    }
  }

  @Test
  void sincronizacaoGeraSugestoesSemAbrirATelaDeReconciliacao() throws Exception {
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-transfer-out",
            "acc-alice",
            "Saída para carteira",
            "-100.00",
            "2026-10-22",
            "POSTED",
            null));
    String wallet = createAccount("CASH", "Carteira");
    createManualTransaction("CREDIT", wallet, "100.00", "Entrada da conta", "2026-10-22");

    alice
        .post("/api/v1/connections/" + connectionId() + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("internal-match-it", "internal-match-it");

    JsonNode summary =
        json(
            alice
                .get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-31")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(summary.path("pendingInternalMatches").asInt()).isEqualTo(1);
  }

  @Test
  void statusDeSincronizacaoExpoeContadorDeReconciliacaoEscopadoPorUsuario() throws Exception {
    String wallet = createAccount("CASH", "Carteira");
    createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    createTransaction("CREDIT", wallet, "100.00", "2026-10-22");
    assertThat(internalMatches("PENDING").path("items")).hasSize(1);

    JsonNode aliceStatus =
        json(
            alice
                .get("/api/v1/sync/status")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(aliceStatus.path("pendingInternalMatches").asLong()).isEqualTo(1);

    JsonNode bobStatus =
        json(
            bob.get("/api/v1/sync/status")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(bobStatus.path("pendingInternalMatches").asLong()).isZero();
  }

  @Test
  void sugereConfirmaEExcluiTransferenciaInterna() throws Exception {
    String wallet = createAccount("CASH", "Carteira");
    String debit = createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    String credit = createTransaction("CREDIT", wallet, "100.00", "2026-10-22");

    JsonNode matches = internalMatches("PENDING");
    assertThat(matches.path("items")).hasSize(1);
    JsonNode match = matches.path("items").get(0);
    assertThat(match.path("kind").asString()).isEqualTo("TRANSFER");
    assertThat(match.path("score").asDouble()).isGreaterThanOrEqualTo(80);
    assertThat(match.path("status").asString()).isEqualTo("PENDING");
    assertThat(match.path("criteriaVersion").asString()).isEqualTo("v2");

    JsonNode debitLeg = match.path("debit");
    assertThat(debitLeg.path("id").asString()).isEqualTo(debit);
    assertThat(debitLeg.path("description").asString()).isEqualTo("Movimento -100.00");
    assertThat(debitLeg.path("accountName").asString()).isEqualTo("Conta Alfa");
    assertThat(debitLeg.path("postedOn").asString()).isEqualTo("2026-10-22");
    assertThat(debitLeg.path("amount").asString()).isEqualTo("-100.00");
    assertThat(debitLeg.path("currency").asString()).isEqualTo("BRL");
    assertThat(debitLeg.path("status").asString()).isEqualTo("POSTED");
    JsonNode creditLeg = match.path("credit");
    assertThat(creditLeg.path("id").asString()).isEqualTo(credit);
    assertThat(creditLeg.path("description").asString()).isEqualTo("Movimento 100.00");
    assertThat(creditLeg.path("accountName").asString()).isEqualTo("Carteira");
    assertThat(creditLeg.path("amount").asString()).isEqualTo("100.00");
    assertThat(creditLeg.path("currency").asString()).isEqualTo("BRL");
    assertThat(match.path("differenceAmount").asString()).isEqualTo("0.00");
    assertThat(match.path("differenceDays").asInt()).isZero();

    JsonNode before = summary("from=2026-10-01&to=2026-10-31");
    // Antes da confirmação as pernas ainda entram nos totais; a exclusão só ocorre após a decisão.
    assertThat(before.path("expenses").asString()).isEqualTo("100.00");
    assertThat(before.path("income").asString()).isEqualTo("100.00");
    assertThat(before.path("pendingInternalMatches").asInt()).isEqualTo(1);

    JsonNode confirmed =
        json(
            alice
                .post("/api/v1/internal-matches/" + match.path("id").asString() + "/confirm", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.decidedAt").isNotEmpty())
                .andExpect(jsonPath("$.debit.id").value(debit))
                .andExpect(jsonPath("$.credit.id").value(credit))
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(confirmed.path("debitTransactionId").asString()).isEqualTo(debit);
    assertThat(confirmed.path("creditTransactionId").asString()).isEqualTo(credit);

    JsonNode after = summary("from=2026-10-01&to=2026-10-31");
    assertThat(after.path("expenses").asString()).isEqualTo("0.00");
    assertThat(after.path("income").asString()).isEqualTo("0.00");
    assertThat(after.path("pendingInternalMatches").asInt()).isZero();

    JsonNode transactions = transactions(alice);
    assertThat(findById(transactions, debit).path("reconciliationState").asString())
        .isEqualTo("MATCHED");
    assertThat(findById(transactions, credit).path("reconciliationState").asString())
        .isEqualTo("MATCHED");

    String expenseCategory =
        json(alice
                .post("/api/v1/categories", Map.of("name", "Despesa T173", "kind", "EXPENSE"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("id")
            .asString();
    alice
        .patch("/api/v1/transactions/" + debit, Map.of("categoryId", expenseCategory))
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("CATEGORY_NATURE_CONFLICT"));

    alice
        .patch("/api/v1/transactions/" + debit, Map.of("amount", "-90.00"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("CONFLICT"));
    alice
        .patch("/api/v1/transactions/" + debit, Map.of("postedOn", "2026-10-23"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("CONFLICT"));
    alice
        .patch("/api/v1/transactions/" + debit, Map.of("description", "Transferência revista"))
        .andExpect(status().isOk());

    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/confirm", null)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("MATCH_ALREADY_DECIDED"));
  }

  @Test
  void classificaPagamentoDeCartaoSeparadamente() throws Exception {
    createTransaction("DEBIT", bankAccountId, "-200.00", "2026-10-22");
    createTransaction("CREDIT", creditAccountId, "200.00", "2026-10-22");

    JsonNode matches = internalMatches("PENDING");
    assertThat(matches.path("items")).hasSize(1);
    assertThat(matches.path("items").get(0).path("kind").asString()).isEqualTo("CARD_PAYMENT");
  }

  @Test
  void normalizaSinalDeCartaoDoPluggyEDetectaPagamentoDeFatura() throws Exception {
    alice
        .put(
            "/api/v1/cards/" + creditAccountId + "/profile",
            Map.of("closingDay", 5, "dueDay", 15, "creditLimit", "5000.00"))
        .andExpect(status().isOk());
    // Convenção do Pluggy em cartões: compra é positiva e pagamento é negativo.
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-bank-card-payment",
            "acc-alice",
            "Pagamento fatura cartão",
            "-300.00",
            "2026-10-22",
            "POSTED",
            null));
    PLUGGY.addTransaction(
        "card-alice",
        new TransactionFixture(
            "tx-card-payment",
            "card-alice",
            "Pagamento recebido",
            "-300.00",
            "2026-10-22",
            "POSTED",
            null));
    PLUGGY.addTransaction(
        "card-alice",
        new TransactionFixture(
            "tx-card-purchase",
            "card-alice",
            "Compra loja",
            "100.00",
            "2026-10-23",
            "POSTED",
            "Compras"));
    sync();

    JsonNode transactions = transactions(alice);
    JsonNode purchase = findTransactionByDescription(transactions, "Compra loja");
    assertThat(purchase.path("amount").asString()).isEqualTo("-100.00");
    assertThat(purchase.path("type").asString()).isEqualTo("DEBIT");
    JsonNode payment = findTransactionByDescription(transactions, "Pagamento recebido");
    assertThat(payment.path("amount").asString()).isEqualTo("300.00");
    assertThat(payment.path("type").asString()).isEqualTo("REFUND");

    JsonNode summary = summary("from=2026-10-01&to=2026-10-31");
    // FR-054/FR-055: o pagamento de fatura é movimento interno e nunca vira despesa, mesmo
    // antes da confirmação; a pendência continua visível em pendingInternalMatches.
    // F19 FR-001: a compra de 23/10 está na fatura que vence em 15/11 e conta em novembro.
    assertThat(summary.path("expenses").asString()).isEqualTo("0.00");
    assertThat(summary("from=2026-11-01&to=2026-11-30").path("expenses").asString())
        .isEqualTo("100.00");
    assertThat(summary.path("pendingInternalMatches").asInt()).isZero();

    JsonNode match = internalMatches("CONFIRMED").path("items").get(0);
    assertThat(match.path("kind").asString()).isEqualTo("CARD_PAYMENT");
    assertThat(match.path("origin").asString()).isEqualTo("AUTO");

    JsonNode after = summary("from=2026-10-01&to=2026-10-31");
    assertThat(after.path("expenses").asString()).isEqualTo("0.00");
    assertThat(summary("from=2026-11-01&to=2026-11-30").path("expenses").asString())
        .isEqualTo("100.00");
    assertThat(after.path("pendingInternalMatches").asInt()).isZero();

    JsonNode invoices =
        json(
            alice
                .get("/api/v1/cards/" + creditAccountId + "/invoices")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    JsonNode invoice = null;
    for (JsonNode candidate : invoices.path("items")) {
      // Sem saldo na fatura anterior, o pagamento antecipa o ciclo da própria data.
      if ("2026-10-06".equals(candidate.path("cycleStart").asString())) {
        invoice = candidate;
      }
    }
    assertThat(invoice).isNotNull();
    JsonNode detail =
        json(
            alice
                .get("/api/v1/invoices/" + invoice.path("id").asString())
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(detail.path("payments")).hasSize(1);
    assertThat(detail.path("payments").get(0).path("paymentAccountId").asString())
        .isEqualTo(bankAccountId);
  }

  @Test
  void reabreCorrespondenciaQuandoDadosImportadosMudamDeSinal() throws Exception {
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-bank",
            "acc-alice",
            "Pagamento fatura cartão",
            "-150.00",
            "2026-10-22",
            "POSTED",
            null));
    PLUGGY.addTransaction(
        "card-alice",
        new TransactionFixture(
            "tx-card",
            "card-alice",
            "Pagamento recebido",
            "-150.00",
            "2026-10-22",
            "POSTED",
            null));
    sync();

    JsonNode match = internalMatches("CONFIRMED").path("items").get(0);
    assertThat(match.path("kind").asString()).isEqualTo("CARD_PAYMENT");
    assertThat(match.path("origin").asString()).isEqualTo("AUTO");

    // A origem passa a reportar o mesmo lançamento como compra: a correspondência automática
    // deixa de fazer sentido e é invalidada em vez de continuar excluindo as pernas.
    PLUGGY.setTransactions(
        "card-alice",
        java.util.List.of(
            new TransactionFixture(
                "tx-card",
                "card-alice",
                "Pagamento recebido",
                "150.00",
                "2026-10-22",
                "POSTED",
                null)));
    sync();

    assertThat(internalMatches("CONFIRMED").path("items")).isEmpty();
    assertThat(internalMatches("INVALIDATED").path("items")).hasSize(1);
    JsonNode card = findTransactionByDescription(transactions(alice), "Pagamento recebido");
    assertThat(card.path("amount").asString()).isEqualTo("-150.00");
    assertThat(card.path("reconciliationState").asString()).isEqualTo("NONE");

    java.util.List<String> reopenAudit =
        jdbcTemplate.queryForList(
            "select metadata::text from audit_event where event_type = 'INTERNAL_MATCH_REOPENED'",
            String.class);
    assertThat(reopenAudit).hasSize(1);
    assertThat(reopenAudit.getFirst())
        .contains("SIGN_MISMATCH")
        .doesNotContain("150.00")
        .doesNotContain("Pagamento");
  }

  @Test
  void reabreCorrespondenciaQuandoValorSaiDaToleranciaOuDataSaiDaJanela() throws Exception {
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-bank-out",
            "acc-alice",
            "Transferência enviada",
            "-150.00",
            "2026-10-22",
            "POSTED",
            null));
    PLUGGY.addTransaction(
        "card-alice",
        new TransactionFixture(
            "tx-card-in",
            "card-alice",
            "Pagamento recebido",
            "-150.00",
            "2026-10-22",
            "POSTED",
            null));
    sync();

    assertThat(internalMatches("CONFIRMED").path("items")).hasSize(1);
    assertThat(internalMatches("CONFIRMED").path("items").get(0).path("origin").asString())
        .isEqualTo("AUTO");

    // A perna do cartão muda de valor para fora da tolerância: o par automático é invalidado.
    PLUGGY.setTransactions(
        "card-alice",
        java.util.List.of(
            new TransactionFixture(
                "tx-card-in",
                "card-alice",
                "Pagamento recebido",
                "-140.00",
                "2026-10-22",
                "POSTED",
                null)));
    sync();

    assertThat(internalMatches("CONFIRMED").path("items")).isEmpty();
    assertThat(internalMatches("INVALIDATED").path("items")).hasSize(1);
    JsonNode card = findTransactionByDescription(transactions(alice), "Pagamento recebido");
    assertThat(card.path("reconciliationState").asString()).isEqualTo("NONE");
  }

  @Test
  void aplicaToleranciaJanelaEIgnoraMesmaConta() throws Exception {
    String wallet = createAccount("CASH", "Carteira");

    // Diferença de 0,40 dentro da tolerância (0,5% de 100,40) e mesma data.
    createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    createTransaction("CREDIT", wallet, "100.40", "2026-10-22");
    assertThat(internalMatches("PENDING").path("items")).hasSize(1);

    cleanUserData();
    // Diferença acima da tolerância.
    createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    createTransaction("CREDIT", wallet, "100.80", "2026-10-22");
    assertThat(internalMatches("PENDING").path("items")).isEmpty();

    cleanUserData();
    // Fora da janela de ±3 dias para transferência.
    createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    createTransaction("CREDIT", wallet, "100.00", "2026-10-16");
    assertThat(internalMatches("PENDING").path("items")).isEmpty();

    cleanUserData();
    // Mesma conta: não é transferência interna.
    createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    createTransaction("CREDIT", bankAccountId, "100.00", "2026-10-22");
    assertThat(internalMatches("PENDING").path("items")).isEmpty();
  }

  @Test
  void naoSugereMovimentoInternoEntreMoedasDiferentes() throws Exception {
    String usdWallet = createAccount("CASH", "Carteira USD", "USD");
    createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    createTransaction("CREDIT", usdWallet, "100.00", "2026-10-22");

    assertThat(internalMatches("PENDING").path("items")).isEmpty();
  }

  @Test
  void abrePernasForaDas100TransacoesMaisRecentes() throws Exception {
    String wallet = createAccount("CASH", "Carteira antiga");
    String debit = createTransaction("DEBIT", bankAccountId, "-123.45", "2026-01-10");
    String credit = createTransaction("CREDIT", wallet, "123.45", "2026-01-10");
    for (int index = 0; index < 100; index++) {
      createTransaction("DEBIT", bankAccountId, "-1.00", "2026-10-22");
    }

    JsonNode recent = transactions(alice);
    assertThat(idsOf(recent)).doesNotContain(debit, credit);

    JsonNode matches = internalMatches("PENDING");
    assertThat(matches.path("items")).hasSize(1);
    JsonNode match = matches.path("items").get(0);
    assertThat(match.path("debit").path("id").asString()).isEqualTo(debit);
    assertThat(match.path("credit").path("id").asString()).isEqualTo(credit);
    assertThat(match.path("debit").path("description").asString()).isEqualTo("Movimento -123.45");
    assertThat(match.path("credit").path("description").asString()).isEqualTo("Movimento 123.45");
    assertThat(match.path("debit").path("accountName").asString()).isEqualTo("Conta Alfa");
    assertThat(match.path("credit").path("accountName").asString()).isEqualTo("Carteira antiga");
    assertThat(match.path("differenceAmount").asString()).isEqualTo("0.00");
    assertThat(match.path("differenceDays").asInt()).isZero();
  }

  @Test
  void calculaDiferencaDeValorEDiasNoBackend() throws Exception {
    String wallet = createAccount("CASH", "Carteira diferença");
    createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-20");
    createTransaction("CREDIT", wallet, "100.10", "2026-10-22");

    JsonNode match = internalMatches("PENDING").path("items").get(0);
    assertThat(match.path("differenceAmount").asString()).isEqualTo("0.10");
    assertThat(match.path("differenceDays").asInt()).isEqualTo(2);
    assertThat(match.path("score").asDouble()).isGreaterThanOrEqualTo(80);
  }

  @Test
  void bloqueiaConfirmacaoComMoedaDiferenteSemAlterarEstado() throws Exception {
    String wallet = createAccount("CASH", "Carteira moeda");
    String debit = createTransaction("DEBIT", bankAccountId, "-80.00", "2026-10-22");
    String credit = createTransaction("CREDIT", wallet, "80.00", "2026-10-22");
    JsonNode match = internalMatches("PENDING").path("items").get(0);
    jdbcTemplate.update(
        "update transaction set currency = ? where id = ?",
        "USD",
        java.util.UUID.fromString(credit));

    JsonNode changed = internalMatches("PENDING").path("items").get(0);
    assertThat(changed.path("debit").path("currency").asString()).isEqualTo("BRL");
    assertThat(changed.path("credit").path("currency").asString()).isEqualTo("USD");
    assertThat(changed.path("differenceAmount").isNull()).isTrue();

    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/confirm", null)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("MATCH_INCOMPATIBLE"));

    JsonNode pending = internalMatches("PENDING");
    assertThat(pending.path("items")).hasSize(1);
    assertThat(pending.path("items").get(0).path("status").asString()).isEqualTo("PENDING");
    JsonNode transaction = findById(transactions(alice), debit);
    assertThat(transaction.path("reconciliationState").asString()).isEqualTo("NONE");
  }

  @Test
  void confirmacaoRevalidaCriteriosDeSugestaoObsoleta() throws Exception {
    String wallet = createAccount("CASH", "Carteira obsoleta");
    String debit = createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    String credit = createTransaction("CREDIT", wallet, "100.00", "2026-10-22");
    JsonNode match = internalMatches("PENDING").path("items").get(0);

    alice
        .patch("/api/v1/transactions/" + credit, Map.of("amount", "90.00"))
        .andExpect(status().isOk());

    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/confirm", null)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("MATCH_INCOMPATIBLE"));

    JsonNode pending = internalMatches("PENDING");
    assertThat(pending.path("items")).hasSize(1);
    assertThat(pending.path("items").get(0).path("status").asString()).isEqualTo("PENDING");
    assertThat(findById(transactions(alice), debit).path("reconciliationState").asString())
        .isEqualTo("NONE");
    assertThat(findById(transactions(alice), credit).path("reconciliationState").asString())
        .isEqualTo("NONE");
  }

  @Test
  void confirmacaoDeSugestaoComPernaRemovidaNaoAlteraEstado() throws Exception {
    String wallet = createAccount("CASH", "Carteira removida");
    String debit = createTransaction("DEBIT", bankAccountId, "-90.00", "2026-10-22");
    String credit = createTransaction("CREDIT", wallet, "90.00", "2026-10-22");
    JsonNode match = internalMatches("PENDING").path("items").get(0);

    // A FK de internal_match remove a sugestão junto com a perna; a confirmação subsequente não
    // pode recriar decisão nem marcar a outra transação.
    alice.delete("/api/v1/transactions/" + credit).andExpect(status().isNoContent());

    assertThat(internalMatches("PENDING").path("items")).isEmpty();
    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/confirm", null)
        .andExpect(status().isNotFound());
    assertThat(findById(transactions(alice), debit).path("reconciliationState").asString())
        .isEqualTo("NONE");
  }

  @Test
  void umaTransacaoParticipaDeNoMaximoUmParConfirmado() throws Exception {
    String wallet = createAccount("CASH", "Carteira única");
    String debit = createTransaction("DEBIT", bankAccountId, "-60.00", "2026-10-22");
    createTransaction("CREDIT", wallet, "60.00", "2026-10-22");
    createTransaction("CREDIT", wallet, "60.00", "2026-10-22");

    JsonNode suggestions = internalMatches("PENDING");
    assertThat(suggestions.path("items")).hasSize(1);
    JsonNode match = suggestions.path("items").get(0);
    assertThat(match.path("debitTransactionId").asString()).isEqualTo(debit);

    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/confirm", null)
        .andExpect(status().isOk());
    assertThat(internalMatches("PENDING").path("items")).isEmpty();
    assertThat(internalMatches("CONFIRMED").path("items")).hasSize(1);
    assertThat(internalMatches("PENDING").path("items")).isEmpty();
  }

  @Test
  void umaTransacaoNaoParticipaDeDoisParesConfirmados() throws Exception {
    String walletOne = createAccount("CASH", "Carteira um");
    String walletTwo = createAccount("CASH", "Carteira dois");
    String debit = createTransaction("DEBIT", bankAccountId, "-100.00", "2026-10-22");
    String creditOne = createTransaction("CREDIT", walletOne, "100.00", "2026-10-22");
    String creditTwo = createTransaction("CREDIT", walletTwo, "100.00", "2026-10-22");
    UUID userId =
        jdbcTemplate.queryForObject(
            "select id from app_user where username_normalized = ?", UUID.class, ALICE);
    // A criação manual já produziu propostas do servidor; o teste controla os pares manualmente.
    jdbcTemplate.update("delete from internal_match where user_id = ?", userId);
    UUID firstMatch = UUID.randomUUID();
    UUID secondMatch = UUID.randomUUID();
    insertPendingMatch(firstMatch, userId, debit, creditOne);
    insertPendingMatch(secondMatch, userId, debit, creditTwo);

    alice
        .post("/api/v1/internal-matches/" + firstMatch + "/confirm", null)
        .andExpect(status().isOk());
    alice
        .post("/api/v1/internal-matches/" + secondMatch + "/confirm", null)
        .andExpect(status().isUnprocessableEntity())
        .andExpect(jsonPath("$.code").value("MATCH_INCOMPATIBLE"));

    assertThat(internalMatches("CONFIRMED").path("items")).hasSize(1);
    assertThat(findById(transactions(alice), creditTwo).path("reconciliationState").asString())
        .isEqualTo("NONE");
  }

  @Test
  void rejeitadoNaoVoltaNaMesmaVersaoDeCriterios() throws Exception {
    String wallet = createAccount("CASH", "Carteira rejeitada");
    createTransaction("DEBIT", bankAccountId, "-40.00", "2026-10-22");
    createTransaction("CREDIT", wallet, "40.00", "2026-10-22");
    JsonNode match = internalMatches("PENDING").path("items").get(0);

    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/reject", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("REJECTED"))
        .andExpect(jsonPath("$.debit.id").exists())
        .andExpect(jsonPath("$.credit.id").exists());

    assertThat(internalMatches("PENDING").path("items")).isEmpty();
    assertThat(internalMatches("REJECTED").path("items")).hasSize(1);
    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/reject", null)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("MATCH_ALREADY_DECIDED"));
  }

  @Test
  void empateEscolheMenorIdentificadorERejeitadoNaoVolta() throws Exception {
    String wallet = createAccount("CASH", "Carteira");
    createTransaction("DEBIT", bankAccountId, "-50.00", "2026-10-22");
    String firstCredit = createTransaction("CREDIT", wallet, "50.00", "2026-10-22");
    String secondCredit = createTransaction("CREDIT", wallet, "50.00", "2026-10-22");

    JsonNode first = internalMatches("PENDING");
    assertThat(first.path("items")).hasSize(1);
    String chosenCredit = first.path("items").get(0).path("creditTransactionId").asString();
    java.util.UUID firstId = java.util.UUID.fromString(firstCredit);
    java.util.UUID secondId = java.util.UUID.fromString(secondCredit);
    String expected = firstId.compareTo(secondId) < 0 ? firstCredit : secondCredit;
    assertThat(chosenCredit).isEqualTo(expected);

    alice
        .post(
            "/api/v1/internal-matches/"
                + first.path("items").get(0).path("id").asString()
                + "/reject",
            null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("REJECTED"));

    JsonNode second = internalMatches("PENDING");
    assertThat(second.path("items")).hasSize(1);
    assertThat(second.path("items").get(0).path("creditTransactionId").asString())
        .isNotEqualTo(chosenCredit);
    assertThat(internalMatches("REJECTED").path("items")).hasSize(1);
  }

  @Test
  void sugestoesSaoIsoladasEntreUsuarios() throws Exception {
    String wallet = createAccount("CASH", "Carteira");
    createTransaction("DEBIT", bankAccountId, "-75.00", "2026-10-22");
    createTransaction("CREDIT", wallet, "75.00", "2026-10-22");
    assertThat(internalMatches("PENDING").path("items")).hasSize(1);

    JsonNode bobMatches =
        json(
            bob.get("/api/v1/internal-matches")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString());
    assertThat(bobMatches.path("items")).isEmpty();
  }

  @Test
  void correspondenciaConfirmadaSobreviveARemocaoETemporariaNaOrigem() throws Exception {
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-out", "acc-alice", "Saída para carteira", "-80.00", "2026-10-22", "POSTED", null));
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-keep", "acc-alice", "Padaria", "-10.00", "2026-10-22", "POSTED", null));
    String wallet = createAccount("CASH", "Carteira");
    createManualTransaction("CREDIT", wallet, "80.00", "Entrada da conta", "2026-10-22");
    sync();

    JsonNode match = internalMatches("PENDING").path("items").get(0);
    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/confirm", null)
        .andExpect(status().isOk());
    JsonNode out = findTransactionByDescription(transactions(alice), "Saída para carteira");
    assertThat(out.path("reconciliationState").asString()).isEqualTo("MATCHED");

    // A perna desaparece temporariamente da origem e depois volta com o mesmo identificador.
    PLUGGY.setTransactions(
        "acc-alice",
        java.util.List.of(
            new TransactionFixture(
                "tx-keep", "acc-alice", "Padaria", "-10.00", "2026-10-22", "POSTED", null)));
    sync();
    JsonNode removed = findTransactionByDescription(transactions(alice), "Saída para carteira");
    assertThat(removed.path("status").asString()).isEqualTo("SOURCE_REMOVED");
    assertThat(internalMatches("CONFIRMED").path("items")).hasSize(1);

    PLUGGY.setTransactions(
        "acc-alice",
        java.util.List.of(
            new TransactionFixture(
                "tx-out",
                "acc-alice",
                "Saída para carteira",
                "-80.00",
                "2026-10-22",
                "POSTED",
                null),
            new TransactionFixture(
                "tx-keep", "acc-alice", "Padaria", "-10.00", "2026-10-22", "POSTED", null)));
    sync();
    JsonNode restored = findTransactionByDescription(transactions(alice), "Saída para carteira");
    assertThat(restored.path("status").asString()).isEqualTo("POSTED");
    assertThat(restored.path("reconciliationState").asString()).isEqualTo("MATCHED");
    assertThat(internalMatches("CONFIRMED").path("items")).hasSize(1);

    JsonNode summary = summary("from=2026-10-01&to=2026-10-31");
    assertThat(summary.path("expenses").asString()).isEqualTo("10.00");
    assertThat(summary.path("income").asString()).isEqualTo("0.00");
  }

  @Test
  void reconheceAutomaticamenteTransferenciaExataUnicaEDesfazerPersiste() throws Exception {
    connectBank("item-alice-two", "Banco Alfa dois", "acc-alice-two", "Conta Alfa dois");
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-auto-out",
            "acc-alice",
            "Saída para conta",
            "-200.00",
            "2026-11-30",
            "POSTED",
            null));
    PLUGGY.addTransaction(
        "acc-alice-two",
        new TransactionFixture(
            "tx-auto-in",
            "acc-alice-two",
            "Entrada da conta",
            "200.00",
            "2026-12-02",
            "POSTED",
            null));
    sync();
    syncInstitution("Banco Alfa dois");

    JsonNode confirmed = internalMatches("CONFIRMED");
    assertThat(confirmed.path("items")).hasSize(1);
    JsonNode match = confirmed.path("items").get(0);
    assertThat(match.path("kind").asString()).isEqualTo("TRANSFER");
    assertThat(match.path("origin").asString()).isEqualTo("AUTO");
    assertThat(match.path("differenceDays").asInt()).isEqualTo(2);
    assertThat(match.path("actions").toString()).contains("UNDO");
    assertThat(internalMatches("PENDING").path("items")).isEmpty();

    JsonNode out = findTransactionByDescription(transactions(alice), "Saída para conta");
    JsonNode in = findTransactionByDescription(transactions(alice), "Entrada da conta");
    assertThat(out.path("matching").path("kind").asString()).isEqualTo("TRANSFER");
    assertThat(in.path("matching").path("origin").asString()).isEqualTo("AUTO");

    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/undo", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("REJECTED"))
        .andExpect(jsonPath("$.origin").value("AUTO"));
    // Repetir a intenção devolve o mesmo resultado.
    alice
        .post("/api/v1/internal-matches/" + match.path("id").asString() + "/undo", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("REJECTED"));

    syncInstitution("Banco Alfa dois");
    assertThat(internalMatches("CONFIRMED").path("items")).isEmpty();
    assertThat(internalMatches("PENDING").path("items")).isEmpty();
    assertThat(internalMatches("REJECTED").path("items")).hasSize(1);
    assertThat(
            findTransactionByDescription(transactions(alice), "Saída para conta")
                .path("reconciliationState")
                .asString())
        .isEqualTo("NONE");
  }

  @Test
  void naoConfirmaEmpateBilateralNemFronteiraDeTresDias() throws Exception {
    connectBank("item-alice-two", "Banco Alfa dois", "acc-alice-two", "Conta Alfa dois");
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-tie-out", "acc-alice", "Saída ambígua", "-150.00", "2026-10-22", "POSTED", null));
    PLUGGY.addTransaction(
        "acc-alice-two",
        new TransactionFixture(
            "tx-tie-in-1", "acc-alice-two", "Entrada um", "150.00", "2026-10-22", "POSTED", null));
    PLUGGY.addTransaction(
        "acc-alice-two",
        new TransactionFixture(
            "tx-tie-in-2",
            "acc-alice-two",
            "Entrada dois",
            "150.00",
            "2026-10-23",
            "POSTED",
            null));
    sync();
    syncInstitution("Banco Alfa dois");

    assertThat(internalMatches("CONFIRMED").path("items")).isEmpty();
    JsonNode page = transactions(alice);
    assertThat(
            findTransactionByDescription(page, "Saída ambígua")
                .path("matching")
                .path("actions")
                .toString())
        .contains("CONFIRM");
    assertThat(page.path("toConfirmCount").asInt()).isEqualTo(1);

    // Fronteira: três dias já não comprovam transferência exata.
    PLUGGY.reset();
    PLUGGY.registerClient(ALICE_CLIENT, "secret-alice");
    PLUGGY.addItem("item-alice", "Banco Alfa", "UPDATED");
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture("acc-alice", "BANK", "CHECKING_ACCOUNT", "Conta Alfa", "1000.00", null));
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture(
            "acc-alice-two", "BANK", "CHECKING_ACCOUNT", "Conta Alfa dois", "0.00", null));
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-edge-out", "acc-alice", "Saída limítrofe", "-90.00", "2026-10-22", "POSTED", null));
    PLUGGY.addTransaction(
        "acc-alice-two",
        new TransactionFixture(
            "tx-edge-in",
            "acc-alice-two",
            "Entrada limítrofe",
            "90.00",
            "2026-10-25",
            "POSTED",
            null));
    sync();
    assertThat(internalMatches("CONFIRMED").path("items")).isEmpty();
  }

  @Test
  void reabreAutomaticoQuandoValorMudaUmCentavo() throws Exception {
    connectBank("item-alice-two", "Banco Alfa dois", "acc-alice-two", "Conta Alfa dois");
    PLUGGY.addTransaction(
        "acc-alice",
        new TransactionFixture(
            "tx-cent-out", "acc-alice", "Saída exata", "-80.00", "2026-10-22", "POSTED", null));
    PLUGGY.addTransaction(
        "acc-alice-two",
        new TransactionFixture(
            "tx-cent-in", "acc-alice-two", "Entrada exata", "80.00", "2026-10-22", "POSTED", null));
    sync();
    syncInstitution("Banco Alfa dois");
    assertThat(internalMatches("CONFIRMED").path("items")).hasSize(1);

    PLUGGY.setTransactions(
        "acc-alice-two",
        java.util.List.of(
            new TransactionFixture(
                "tx-cent-in",
                "acc-alice-two",
                "Entrada exata",
                "80.01",
                "2026-10-22",
                "POSTED",
                null)));
    syncInstitution("Banco Alfa dois");

    assertThat(internalMatches("CONFIRMED").path("items")).isEmpty();
    assertThat(internalMatches("INVALIDATED").path("items")).hasSize(1);
    assertThat(internalMatches("INVALIDATED").path("items").get(0).path("reason").asString())
        .contains("VALUE_CHANGED");
  }

  @Test
  void pagamentoDeFaturaEntreCategoriasTransferenciaEPareado() throws Exception {
    importar("acc-alice", "tx-t2-deb", "Pagamento de fatura", "-28.60", "2026-12-01", "POSTED");
    importar("card-alice", "tx-t2-cred", "Pagamento recebido", "-28.60", "2026-12-01", "POSTED");
    sync();

    assertThat(categoriasDosPares()).containsOnly("Transferências internas");
    JsonNode matches = internalMatches("CONFIRMED").path("items");
    assertThat(matches).hasSize(1);
    assertThat(matches.get(0).path("kind").asString()).isEqualTo("CARD_PAYMENT");
    assertThat(matches.get(0).path("origin").asString()).isEqualTo("AUTO");
  }

  @Test
  void pagamentoDeFaturaDivergenteEntreCategoriasTransferenciaESugerido() throws Exception {
    importar("acc-alice", "tx-t2-deb-s", "Pagamento de fatura", "-28.60", "2026-12-01", "POSTED");
    importar("card-alice", "tx-t2-cred-s", "Pagamento recebido", "-28.65", "2026-12-01", "POSTED");
    sync();

    JsonNode matches = internalMatches("PENDING").path("items");
    assertThat(matches).hasSize(1);
    assertThat(matches.get(0).path("kind").asString()).isEqualTo("CARD_PAYMENT");
  }

  @Test
  void boletoPendenteNoCartaoEPareadoComDebitoPostado() throws Exception {
    importar(
        "acc-alice", "tx-t2-boleto", "DÉB. PAGAMENTO DE BOLETO", "-178.92", "2026-12-01", "POSTED");
    importar(
        "card-alice",
        "tx-t2-pend",
        "PAGAMENTO-BOLETO BANCARIO",
        "-178.92",
        "2026-12-01",
        "PENDING");
    sync();

    JsonNode matches = internalMatches("CONFIRMED").path("items");
    assertThat(matches).hasSize(1);
    assertThat(matches.get(0).path("kind").asString()).isEqualTo("CARD_PAYMENT");
  }

  @Test
  void transferenciaEntreCategoriasTransferenciaContinuaIgnorada() throws Exception {
    PLUGGY.addAccount(
        "item-alice",
        new AccountFixture("acc-alice-2", "BANK", "CHECKING_ACCOUNT", "Conta Dois", "0.00", null));
    importar("acc-alice", "tx-t2-pix-out", "Pix enviado", "-50.00", "2026-12-01", "POSTED");
    importar("acc-alice-2", "tx-t2-pix-in", "Pix recebido", "50.10", "2026-12-01", "POSTED");
    sync();

    assertThat(internalMatches("CONFIRMED").path("items")).isEmpty();
    assertThat(internalMatches("PENDING").path("items")).isEmpty();
  }

  private void importar(
      String account, String id, String description, String amount, String date, String status) {
    PLUGGY.addTransaction(
        account,
        new TransactionFixture(
            id, account, description, amount, date, status, "Same person transfer"));
  }

  private java.util.List<String> categoriasDosPares() throws Exception {
    java.util.List<String> names = new java.util.ArrayList<>();
    for (JsonNode transaction : transactions(alice).path("items")) {
      names.add(transaction.path("categoryName").asString());
    }
    return names;
  }

  private void connectBank(String itemId, String institution, String accountId, String alias)
      throws Exception {
    PLUGGY.addItem(itemId, institution, "UPDATED");
    PLUGGY.addAccount(
        itemId, new AccountFixture(accountId, "BANK", "CHECKING_ACCOUNT", alias, "0.00", null));
    alice.post("/api/v1/connections", Map.of("itemId", itemId)).andExpect(status().isCreated());
  }

  private void syncInstitution(String institution) throws Exception {
    String id = null;
    for (JsonNode connection :
        json(alice
                .get("/api/v1/connections")
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString())
            .path("items")) {
      if (institution.equals(connection.path("institutionName").asString())) {
        id = connection.path("id").asString();
      }
    }
    assertThat(id).as("conexão " + institution).isNotNull();
    alice.post("/api/v1/connections/" + id + "/sync", null).andExpect(status().isAccepted());
    syncJobService.processNext("internal-match-it", "internal-match-it");
  }

  private void insertPendingMatch(
      UUID matchId, UUID userId, String debitTransactionId, String creditTransactionId) {
    java.sql.Timestamp now = java.sql.Timestamp.from(java.time.Instant.now());
    jdbcTemplate.update(
        """
        insert into internal_match
          (id, user_id, kind, debit_transaction_id, credit_transaction_id, score,
           criteria_version, status, created_at, updated_at, version)
        values (?, ?, 'TRANSFER', ?, ?, 100.00, 'v2', 'PENDING', ?, ?, 0)
        """,
        matchId,
        userId,
        UUID.fromString(debitTransactionId),
        UUID.fromString(creditTransactionId),
        now,
        now);
  }

  private void cleanUserData() {
    // Remove transações do teste anterior sem apagar usuários/integrações.
    jdbcTemplate.execute("delete from internal_match");
    jdbcTemplate.execute("delete from transaction_correction");
    jdbcTemplate.execute("delete from external_identity_history");
    jdbcTemplate.execute("delete from transaction");
  }

  private String connectionId() throws Exception {
    return json(alice
            .get("/api/v1/connections")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("items")
        .get(0)
        .path("id")
        .asString();
  }

  private String createManualTransaction(
      String type, String accountId, String amount, String description, String postedOn)
      throws Exception {
    return json(alice
            .post(
                "/api/v1/transactions",
                Map.of(
                    "accountId", accountId,
                    "type", type,
                    "amount", amount,
                    "description", description,
                    "postedOn", postedOn))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString())
        .path("id")
        .asString();
  }

  private String createAccount(String type, String alias) throws Exception {
    return createAccount(type, alias, "BRL");
  }

  private String createAccount(String type, String alias, String currency) throws Exception {
    String body =
        alice
            .post(
                "/api/v1/accounts",
                Map.of(
                    "type", type,
                    "alias", alias,
                    "referenceBalance", "0.00",
                    "referenceDate", "2026-10-23T12:00:00Z",
                    "currency", currency))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return jsonMarker(body);
  }

  private String createTransaction(String type, String accountId, String amount, String postedOn)
      throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("accountId", accountId);
    request.put("type", type);
    request.put("postedOn", postedOn);
    request.put("amount", amount);
    request.put("description", "Movimento " + amount);
    String body =
        alice
            .post("/api/v1/transactions", request)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return json(body).path("id").asString();
  }

  private JsonNode internalMatches(String status) throws Exception {
    return json(
        alice
            .get("/api/v1/internal-matches?status=" + status)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode accounts(AuthTestClient client) throws Exception {
    return json(
        client
            .get("/api/v1/accounts")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private JsonNode transactions(AuthTestClient client) throws Exception {
    return json(
        client
            .get("/api/v1/transactions?limit=100&status=ALL")
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private static JsonNode findById(JsonNode page, String id) {
    for (JsonNode item : page.path("items")) {
      if (id.equals(item.path("id").asString())) {
        return item;
      }
    }
    throw new AssertionError("Transação não encontrada: " + id);
  }

  private static java.util.List<String> idsOf(JsonNode page) {
    java.util.List<String> ids = new java.util.ArrayList<>();
    for (JsonNode item : page.path("items")) {
      ids.add(item.path("id").asString());
    }
    return ids;
  }

  private static JsonNode findTransactionByDescription(JsonNode page, String description) {
    for (JsonNode item : page.path("items")) {
      if (description.equals(item.path("description").asString())) {
        return item;
      }
    }
    throw new AssertionError("Transação não encontrada: " + description);
  }

  private void sync() throws Exception {
    alice
        .post("/api/v1/connections/" + connectionId() + "/sync", null)
        .andExpect(status().isAccepted());
    syncJobService.processNext("internal-match-it", "internal-match-it");
  }

  private JsonNode summary(String query) throws Exception {
    return json(
        alice
            .get("/api/v1/dashboard/summary?" + query)
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString());
  }

  private String jsonMarker(String body) {
    return json(body).path("id").asString();
  }

  private JsonNode json(String body) {
    return jsonMapper.readTree(body);
  }
}

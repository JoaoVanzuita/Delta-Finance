package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.support.RecurringPluggyBase;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Compra, parcela individual, origem agregada e pagamento de fatura, sem efeito no motor. */
class RecurringCardIT extends RecurringPluggyBase {

  private static final String MANUAL = "mode=MANUAL&from=2027-05-01&to=2027-05-31";

  private String bank;
  private String card;

  @BeforeEach
  void importCard() throws Exception {
    stubAccount("item-cartao", "acc-banco", "BANK");
    PLUGGY.addAccount(
        "item-cartao",
        new com.deltafinance.support.PluggyStub.AccountFixture(
            "acc-cartao", "CREDIT", "CREDIT_CARD", "Cartão sintético", "0.00", null));
    // No cartão a origem informa compra positiva e pagamento negativo.
    stubTransaction("acc-cartao", "t-1", "Assinatura de vídeo", "49.90", "2027-05-05", "POSTED");
    stubTransaction("acc-cartao", "t-2", "Loja parcelada", "49.90", "2027-05-04", "POSTED");
    stubTransaction("acc-cartao", "t-3", "Parcela individual", "49.90", "2027-05-03", "POSTED");
    stubTransaction("acc-cartao", "t-4", "Credito recebido", "-49.90", "2027-05-05", "POSTED");
    stubTransaction(
        "acc-banco", "t-5", "Pagamento de fatura do cartao", "-49.90", "2027-05-05", "POSTED");
    stubTransaction("acc-banco", "t-6", "Boleto academia", "-49.90", "2027-05-05", "POSTED");
    stubTransaction("acc-banco", "t-7", "Debito vinculado", "-49.90", "2027-05-05", "POSTED");
    connect("item-cartao");
    bank = importedAccount("BANK");
    card = importedAccount("CREDIT");
    ok(
        alice.put(
            "/api/v1/cards/" + card + "/profile",
            Map.of("closingDay", 20, "dueDay", 28, "creditLimit", "5000.00")));
    createRule(alice, ruleBody("Streaming", "EXPENSE", card, "MONTHLY", "2027-05-05", "49.90"));
    expense(alice, "Débito bancário", bank, "2027-05-05", "49.90");
  }

  @Test
  void somenteComprasEfetivasSaoCandidatasEODecidirNaoTocaAFatura() throws Exception {
    String subscription = importedTransaction("Assinatura de vídeo");
    String aggregated = importedTransaction("Loja parcelada");
    String parcel = importedTransaction("Parcela individual");
    String invoice =
        ok(alice.get("/api/v1/cards/" + card + "/invoices"))
            .path("items")
            .get(0)
            .path("id")
            .asString();
    // Compra que originou o plano: várias parcelas ativas sobre o mesmo lançamento.
    json(
        alice.post(
            "/api/v1/invoices/" + invoice + "/items",
            Map.of(
                "kind", "PURCHASE",
                "reportingEffect", "EXPENSE_INCREASE",
                "description", "Plano parcelado",
                "amount", "49.90",
                "occurredOn", "2027-05-04",
                "transactionId", aggregated,
                "installmentNumber", 1,
                "totalInstallments", 3)),
        201);
    assertThat(activeItems(aggregated)).isGreaterThanOrEqualTo(2);
    // Um único item de plano ligado ao lançamento é a própria parcela efetivada.
    jdbcTemplate.update(
        "update invoice_item set installment_number = 2, total_installments = 3"
            + " where transaction_id = cast(? as uuid)",
        parcel);
    json(
        alice.post(
            "/api/v1/invoices/" + invoice + "/payments",
            Map.of("paymentAccountId", bank, "amount", "49.90", "paidOn", "2027-05-05")),
        201);

    String cardOccurrence = occurrenceId(alice, "Streaming");
    assertThat(candidateIds(candidates(alice, cardOccurrence, MANUAL)))
        .containsExactlyInAnyOrder(subscription, parcel);

    // A perna bancária do pagamento fica fora; uma conta comum paga por boleto é candidata.
    String bankOccurrence = occurrenceId(alice, "Débito bancário");
    var bankCandidates = candidateIds(candidates(alice, bankOccurrence, MANUAL));
    assertThat(bankCandidates)
        .contains(importedTransaction("Boleto academia"))
        .doesNotContain(importedTransaction("Pagamento de fatura do cartao"));
    for (String source :
        jdbcTemplate.queryForList(
            "select cast(source_transaction_id as text) from invoice_payment"
                + " where status = 'CONFIRMED'",
            String.class)) {
      assertThat(bankCandidates).doesNotContain(source);
    }
    json(previewRequest(alice, cardOccurrence, aggregated, "MANUAL"), 409);
    json(
        previewRequest(
            alice, bankOccurrence, importedTransaction("Pagamento de fatura do cartao"), "MANUAL"),
        409);

    String rows = financialRows();
    JsonNode matched = confirm(alice, cardOccurrence, subscription, "SUGGESTED");
    assertThat(financialRows()).isEqualTo(rows);
    undo(alice, matched);
    assertThat(financialRows()).isEqualTo(rows);
  }

  private int activeItems(String transactionId) {
    return count(
        "select count(*) from invoice_item"
            + " where transaction_id = cast(? as uuid) and removed_at is null",
        transactionId);
  }
}

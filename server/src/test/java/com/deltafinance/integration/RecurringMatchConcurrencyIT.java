package com.deltafinance.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.recurring.application.RecurringMatchPreview;
import com.deltafinance.recurring.application.RecurringMatchService;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.support.RecurringTestBase;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Disputas, revisão vencida, alteração entre prévia e commit e rollback, nos serviços. */
class RecurringMatchConcurrencyIT extends RecurringTestBase {

  @Autowired private RecurringMatchService matches;
  @Autowired private RecurringMatchPreview previews;

  private UUID user;
  private String account;
  private UUID rent;
  private UUID fee;
  private UUID debit;
  private UUID other;

  @BeforeEach
  void fixtures() throws Exception {
    account = account(alice, "Conta disputa");
    expense(alice, "Aluguel", account, "2027-05-05", "1000.00");
    expense(alice, "Condomínio", account, "2027-05-05", "1000.00");
    debit =
        UUID.fromString(transaction(alice, "DEBIT", account, "1000.00", "Débito", "2027-05-05"));
    other =
        UUID.fromString(transaction(alice, "DEBIT", account, "1000.00", "Débito", "2027-05-05"));
    rent = UUID.fromString(occurrenceId(alice, "Aluguel"));
    fee = UUID.fromString(occurrenceId(alice, "Condomínio"));
    user = userId(ALICE);
  }

  @Test
  void mesmoParSimultaneoTemUmUnicoEfeito() throws Exception {
    String token = token(rent, debit);
    List<String> results =
        race(() -> confirm(rent, debit, token), () -> confirm(rent, debit, token));

    assertThat(results).containsExactly(results.get(0), results.get(0));
    assertThat(results.get(0)).startsWith("OK");
    assertActive(1);
    assertThat(count("select count(*) from recurring_history where action = 'MATCH_CONFIRMED'"))
        .isEqualTo(1);
    // Reenvio tardio devolve o vínculo vigente.
    assertThat(confirm(rent, debit, token)).isEqualTo(results.get(0));
  }

  @Test
  void duasOcorrenciasDisputandoUmLancamentoTemUmVencedor() throws Exception {
    String rentToken = token(rent, debit);
    String feeToken = token(fee, debit);

    List<String> results =
        race(() -> confirm(rent, debit, rentToken), () -> confirm(fee, debit, feeToken));

    assertOneWinner(results);
    assertActive(1);
  }

  @Test
  void doisLancamentosDisputandoUmaOcorrenciaTemUmVencedor() throws Exception {
    String first = token(rent, debit);
    String second = token(rent, other);

    List<String> results =
        race(() -> confirm(rent, debit, first), () -> confirm(rent, other, second));

    assertOneWinner(results);
    assertActive(1);
  }

  @Test
  void correcaoOuRemocaoEntrePreviaEConfirmacaoExigeNovaRevisao() throws Exception {
    String token = token(rent, debit);
    long version = ok(alice.get("/api/v1/transactions/" + debit)).path("version").asLong();
    ok(
        alice.patch(
            "/api/v1/transactions/" + debit, Map.of("amount", "999.00", "version", version)));
    assertThat(confirm(rent, debit, token)).isEqualTo("RECURRING_REVIEW_CHANGED");

    String removed = token(rent, other);
    jdbcTemplate.update("update transaction set status = 'SOURCE_REMOVED' where id = ?", other);
    assertThat(confirm(rent, other, removed)).isEqualTo("RECURRING_REVIEW_CHANGED");
    assertActive(0);
  }

  @Test
  void revisaoExpiraEFalhaAntesDoCommitNaoDeixaMetade() {
    String token = token(rent, debit);
    clock.advance(java.time.Duration.ofMinutes(31));
    assertThat(confirm(rent, debit, token)).isEqualTo("RECURRING_REVIEW_CHANGED");

    String fresh = token(rent, debit);
    jdbcTemplate.execute(
        "alter table recurring_history add constraint falha_sintetica"
            + " check (action <> 'MATCH_CONFIRMED') not valid");
    try {
      assertThat(confirm(rent, debit, fresh)).startsWith("FAILURE");
      assertActive(0);
      assertThat(count("select version from recurring_occurrence where id = ?", rent)).isEqualTo(1);
    } finally {
      jdbcTemplate.execute("alter table recurring_history drop constraint falha_sintetica");
    }
    assertThat(confirm(rent, debit, fresh)).startsWith("OK");
  }

  private String token(UUID occurrence, UUID transaction) {
    return previews.preview(user, occurrence, transaction, "MANUAL").reviewToken();
  }

  private String confirm(UUID occurrence, UUID transaction, String token) {
    try {
      return "OK " + matches.confirm(user, occurrence, transaction, "MANUAL", token).match();
    } catch (ApiException exception) {
      return exception.code();
    } catch (RuntimeException exception) {
      return "FAILURE " + exception.getClass().getSimpleName();
    }
  }

  private static List<String> race(
      java.util.function.Supplier<String> left, java.util.function.Supplier<String> right)
      throws Exception {
    CyclicBarrier barrier = new CyclicBarrier(2);
    try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
      List<CompletableFuture<String>> futures = new ArrayList<>();
      for (var work : List.of(left, right)) {
        futures.add(
            CompletableFuture.supplyAsync(
                () -> {
                  try {
                    barrier.await();
                  } catch (Exception exception) {
                    throw new IllegalStateException(exception);
                  }
                  return work.get();
                },
                executor));
      }
      return List.of(futures.get(0).get(), futures.get(1).get());
    }
  }

  private static void assertOneWinner(List<String> results) {
    assertThat(results).filteredOn(result -> result.startsWith("OK")).hasSize(1);
    assertThat(results)
        .filteredOn(result -> !result.startsWith("OK"))
        .containsExactly("RECURRING_MATCH_CONFLICT");
  }

  private void assertActive(int expected) {
    assertThat(count("select count(*) from recurring_match where state = 'ACTIVE'"))
        .isEqualTo(expected);
  }
}

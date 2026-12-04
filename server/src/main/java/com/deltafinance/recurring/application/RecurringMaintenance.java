package com.deltafinance.recurring.application;

import com.deltafinance.recurring.infrastructure.persistence.RecurringStore;
import com.deltafinance.shared.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.function.BiFunction;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Manutenção local: completa janelas vencidas e registra invalidações sem depender de tela.
 *
 * <p>O titular vem do registro persistido. Falha de um titular não interrompe os demais e é
 * repetida na passagem seguinte; o diagnóstico não contém dados financeiros.
 */
@Service
public class RecurringMaintenance {

  private static final Logger LOG = LoggerFactory.getLogger(RecurringMaintenance.class);
  private static final int BATCH = 50;

  private final RecurringStore store;
  private final OccurrenceGenerationService generation;
  private final RecurringMatchRevalidation revalidation;
  private final Clock clock;

  RecurringMaintenance(
      RecurringStore store,
      OccurrenceGenerationService generation,
      RecurringMatchRevalidation revalidation,
      Clock clock) {
    this.store = store;
    this.generation = generation;
    this.revalidation = revalidation;
    this.clock = clock;
  }

  public void run() {
    forEachPage(
        (after, limit) -> store.usersPendingMaintenance(clock.today(), after, limit),
        generation::generate);
    forEachPage(store::usersWithActiveMatches, revalidation::revalidate);
  }

  private static void forEachPage(BiFunction<UUID, Integer, List<UUID>> page, Consumer<UUID> work) {
    UUID after = new UUID(0L, 0L);
    while (true) {
      List<UUID> users = page.apply(after, BATCH);
      for (UUID userId : users) {
        try {
          work.accept(userId);
        } catch (RuntimeException exception) {
          LOG.warn(
              "Manutenção de previsões falhou; nova tentativa na próxima passagem: error={}",
              exception.getClass().getSimpleName());
        }
      }
      if (users.size() < BATCH) {
        return;
      }
      after = users.getLast();
    }
  }
}

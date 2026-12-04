package com.deltafinance.recurring.application;

import java.util.function.Supplier;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/** Fronteiras transacionais da recorrência. */
@Component
class RecurringTransactions {

  private static final int MAX_ATTEMPTS = 5;

  private final TransactionTemplate write;
  private final TransactionTemplate decision;
  private final TransactionTemplate read;

  RecurringTransactions(PlatformTransactionManager manager) {
    this.write = new TransactionTemplate(manager);
    this.decision = new TransactionTemplate(manager);
    this.decision.setIsolationLevel(TransactionDefinition.ISOLATION_SERIALIZABLE);
    this.read = new TransactionTemplate(manager);
    this.read.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
    this.read.setReadOnly(true);
  }

  <T> T write(Supplier<T> work) {
    return write.execute(status -> work.get());
  }

  /**
   * Decisão que cruza módulos: serializável, com repetição limitada que revalida tudo.
   *
   * <p>Colisão de unicidade também repete, para que a nova leitura responda com o conflito próprio.
   */
  <T> T decide(Supplier<T> work) {
    for (int attempt = 1; ; attempt++) {
      try {
        return decision.execute(status -> work.get());
      } catch (ConcurrencyFailureException | DuplicateKeyException exception) {
        if (attempt >= MAX_ATTEMPTS) {
          throw RecurringErrors.matchConflict();
        }
      }
    }
  }

  <T> T read(Supplier<T> work) {
    return read.execute(status -> work.get());
  }
}

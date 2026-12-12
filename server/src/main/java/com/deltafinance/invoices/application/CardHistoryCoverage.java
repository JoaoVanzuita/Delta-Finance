package com.deltafinance.invoices.application;

import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.TransactionImportService;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Desde quando o histórico importado de um cartão é completo.
 *
 * <p>Vale o início da janela pedida na primeira importação da conexão ou, se houver, o lançamento
 * importado mais antigo dela. Cartão sem conexão (manual) não tem recorte.
 */
@Component
class CardHistoryCoverage {

  private final JdbcTemplate jdbc;
  private final Clock clock;

  CardHistoryCoverage(JdbcTemplate jdbc, Clock clock) {
    this.jdbc = jdbc;
    this.clock = clock;
  }

  Optional<LocalDate> start(UUID userId, UUID cardAccountId) {
    return jdbc
        .query(
            "select c.created_at, (select min(t.posted_on) from transaction t "
                + "join financial_account s on s.id = t.account_id and s.user_id = t.user_id "
                + "where s.connection_id = c.id and t.user_id = a.user_id "
                + "and t.source = 'IMPORTED') "
                + "from financial_account a "
                + "join pluggy_connection c on c.id = a.connection_id and c.user_id = a.user_id "
                + "where a.id = ? and a.user_id = ?",
            (rs, row) -> {
              Timestamp connectedAt = rs.getTimestamp(1);
              LocalDate window =
                  LocalDate.ofInstant(connectedAt.toInstant(), clock.zone())
                      .minusMonths(TransactionImportService.MONTHS_INITIAL);
              LocalDate oldest = rs.getObject(2, LocalDate.class);
              return oldest != null && oldest.isBefore(window) ? oldest : window;
            },
            cardAccountId,
            userId)
        .stream()
        .findFirst();
  }
}

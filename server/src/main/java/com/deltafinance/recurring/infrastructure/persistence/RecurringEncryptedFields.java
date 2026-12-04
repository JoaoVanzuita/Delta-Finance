package com.deltafinance.recurring.infrastructure.persistence;

import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.money.Money;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Campos cifrados da recorrência, cada cópia no próprio contexto autenticado.
 *
 * <p>Falha de leitura é erro da operação: nunca vira valor em aberto.
 */
@Component
public class RecurringEncryptedFields {

  public static final String RULE = "recurring_rule";
  public static final String OCCURRENCE = "recurring_occurrence";
  public static final String MATCH = "recurring_match";
  public static final String HISTORY = "recurring_history";

  private final CryptoService cryptoService;
  private final EncryptedValueReader reader;

  public RecurringEncryptedFields(CryptoService cryptoService, EncryptedValueReader reader) {
    this.cryptoService = cryptoService;
    this.reader = reader;
  }

  public byte[] seal(UUID userId, String table, String column, UUID recordId, String value) {
    return value == null
        ? null
        : cryptoService.encrypt(value, new CryptoContext(userId, table, column, recordId));
  }

  public byte[] sealAmount(
      UUID userId, String table, String column, UUID recordId, BigDecimal value) {
    return seal(userId, table, column, recordId, value == null ? null : Money.plain(value));
  }

  public String open(UUID userId, String table, String column, UUID recordId, byte[] value) {
    return reader.read(userId, table, column, recordId, value);
  }

  public BigDecimal openAmount(
      UUID userId, String table, String column, UUID recordId, byte[] value) {
    return reader.readMoney(userId, table, column, recordId, value);
  }
}

package com.deltafinance.budgets.application;

import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import java.time.LocalDate;
import java.util.Base64;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Cursor opaco da composição, vinculado ao titular, revisão e alvo. */
@Component
public class BudgetEntryCursorService {

  private static final String TABLE = "budget_entry_cursor";
  private static final String COLUMN = "claims";
  private static final String SEPARATOR = "\u001f";
  private static final String PREFIX = "v1";

  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;

  public BudgetEntryCursorService(
      CryptoService cryptoService, EncryptedValueReader encryptedValueReader) {
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
  }

  public String issue(
      UUID userId,
      java.time.YearMonth month,
      String revision,
      String scope,
      UUID categoryId,
      String view,
      LocalDate occurredOn,
      String lineId) {
    String claims =
        String.join(
            SEPARATOR,
            PREFIX,
            month.toString(),
            revision,
            scope,
            categoryId == null ? "-" : categoryId.toString(),
            view,
            occurredOn.toString(),
            lineId);
    byte[] encrypted =
        cryptoService.encrypt(claims, new CryptoContext(userId, TABLE, COLUMN, userId));
    return Base64.getUrlEncoder().withoutPadding().encodeToString(encrypted);
  }

  public CursorClaims read(UUID userId, String cursor) {
    if (cursor == null || cursor.isBlank()) {
      throw new ValidationException("cursor", "Cursor inválido.");
    }
    byte[] encrypted;
    try {
      encrypted = Base64.getUrlDecoder().decode(cursor);
    } catch (RuntimeException exception) {
      throw new ValidationException("cursor", "Cursor inválido.");
    }
    String claims;
    try {
      claims =
          encryptedValueReader.read(encrypted, new CryptoContext(userId, TABLE, COLUMN, userId));
    } catch (RuntimeException exception) {
      // Cursor de outro titular ou adulterado não pode revelar a diferença.
      throw new NotFoundException();
    }
    try {
      String[] parts = claims.split(SEPARATOR, -1);
      if (parts.length != 8 || !PREFIX.equals(parts[0])) {
        throw new ValidationException("cursor", "Cursor inválido.");
      }
      return new CursorClaims(
          java.time.YearMonth.parse(parts[1]),
          parts[2],
          parts[3],
          "-".equals(parts[4]) ? null : UUID.fromString(parts[4]),
          parts[5],
          LocalDate.parse(parts[6]),
          parts[7]);
    } catch (ValidationException exception) {
      throw exception;
    } catch (RuntimeException exception) {
      throw new ValidationException("cursor", "Cursor inválido.");
    }
  }

  public record CursorClaims(
      java.time.YearMonth month,
      String revision,
      String scope,
      UUID categoryId,
      String view,
      LocalDate occurredOn,
      String lineId) {}
}

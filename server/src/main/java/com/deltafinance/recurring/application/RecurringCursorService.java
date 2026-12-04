package com.deltafinance.recurring.application;

import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.errors.ValidationException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Cursor opaco autenticado, vinculado ao titular e aos filtros. */
@Component
class RecurringCursorService {

  private final IndexHmacService hmacService;

  RecurringCursorService(IndexHmacService hmacService) {
    this.hmacService = hmacService;
  }

  String encode(UUID userId, String filters, String position) {
    String raw = position + "|" + sign(userId, filters, position);
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(raw.getBytes(StandardCharsets.UTF_8));
  }

  /** Posição gravada, ou {@code null} sem cursor. */
  String decode(UUID userId, String filters, String cursor) {
    if (cursor == null || cursor.isBlank()) {
      return null;
    }
    try {
      String raw = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
      int separator = raw.lastIndexOf('|');
      String position = raw.substring(0, separator);
      if (MessageDigest.isEqual(
          raw.substring(separator + 1).getBytes(StandardCharsets.UTF_8),
          sign(userId, filters, position).getBytes(StandardCharsets.UTF_8))) {
        return position;
      }
    } catch (IllegalArgumentException | IndexOutOfBoundsException exception) {
      throw invalid();
    }
    throw invalid();
  }

  private String sign(UUID userId, String filters, String position) {
    return hmacService.hmacHex("recurring-cursor", userId + "|" + filters + "|" + position);
  }

  private static ValidationException invalid() {
    return new ValidationException("cursor", "Cursor inválido.");
  }
}

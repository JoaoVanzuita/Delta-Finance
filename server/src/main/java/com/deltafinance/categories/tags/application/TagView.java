package com.deltafinance.categories.tags.application;

import java.time.Instant;
import java.util.UUID;

/** Representação pública de uma tag; o ciphertext e o HMAC permanecem internos. */
public record TagView(UUID id, String name, String color, Instant createdAt, Instant archivedAt) {

  public boolean archived() {
    return archivedAt != null;
  }
}

package com.deltafinance.connections.domain;

/** Disponibilidade de um produto na origem, conforme evidência conclusiva do provedor. */
public enum ProductOriginAvailability {
  AVAILABLE,
  PARTIAL,
  PENDING_AUTHORIZATION,
  UNAVAILABLE,
  TEMPORARILY_UNAVAILABLE,
  NOT_SHARED,
  UNKNOWN,
  ERROR,
  NOT_APPLICABLE
}

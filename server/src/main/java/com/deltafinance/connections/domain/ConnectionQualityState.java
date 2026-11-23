package com.deltafinance.connections.domain;

/** Estado derivado de qualidade/frescor dos dados de uma conexão. */
public enum ConnectionQualityState {
  UPDATED,
  POSSIBLY_OUTDATED,
  UNKNOWN,
  IMPORT_PENDING,
  PARTIAL,
  TEMPORARY_ERROR,
  ACTION_REQUIRED,
  NO_DATA
}

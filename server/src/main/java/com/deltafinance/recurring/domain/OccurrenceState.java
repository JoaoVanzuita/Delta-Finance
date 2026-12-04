package com.deltafinance.recurring.domain;

public enum OccurrenceState {
  UPCOMING,
  DUE,
  OVERDUE,
  MATCHED,
  SKIPPED;

  /** Estados que ainda compõem o previsto em aberto. */
  public boolean isOpen() {
    return this == UPCOMING || this == DUE || this == OVERDUE;
  }
}

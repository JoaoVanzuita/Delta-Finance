package com.deltafinance.reconciliation.domain;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** Tipo de movimento interno detectado e a janela aceita para cada um. */
public enum InternalMatchKind {
  TRANSFER(3),
  CARD_PAYMENT(7);

  private final int windowDays;

  InternalMatchKind(int windowDays) {
    this.windowDays = windowDays;
  }

  public int windowDays() {
    return windowDays;
  }

  /** A data de cada perna pode diferir dentro da janela do tipo de correspondência. */
  public boolean withinWindow(LocalDate first, LocalDate second) {
    if (first == null || second == null) {
      return false;
    }
    return Math.abs(ChronoUnit.DAYS.between(first, second)) <= windowDays;
  }
}
